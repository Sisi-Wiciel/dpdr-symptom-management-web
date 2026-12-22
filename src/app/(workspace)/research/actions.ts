"use server";

import { EnrollmentStatus, MembershipRole, UserRole } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getRequestAuditMeta } from "@/lib/auth/rate-limit";
import { hashPassword, requireViewerSession } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import {
  enrollPatientSchema,
  resetPatientPasswordSchema,
  updateEnrollmentSchema,
  updateProjectSettingsSchema,
} from "@/lib/validation/schemas";

const RESEARCH_ROLES = [
  UserRole.RESEARCH_ASSISTANT,
  UserRole.PROJECT_OWNER,
  UserRole.PLATFORM_ADMIN,
];

function researchRedirect(projectId: string | null, query: string): never {
  const prefix = projectId ? `project=${encodeURIComponent(projectId)}&` : "";
  redirect(`/research?${prefix}${query}`);
}

async function assertProjectStaffAccess(
  userId: string,
  role: UserRole,
  projectId: string,
  requireOwner = false,
) {
  if (role === UserRole.PLATFORM_ADMIN) {
    return true;
  }
  const membership = await prisma.projectMembership.findFirst({
    where: {
      userId,
      projectId,
      role: requireOwner
        ? MembershipRole.OWNER
        : { in: [MembershipRole.RESEARCH_ASSISTANT, MembershipRole.OWNER] },
    },
    select: { id: true },
  });
  return Boolean(membership);
}

export async function enrollPatientAction(formData: FormData) {
  const session = await requireViewerSession(RESEARCH_ROLES, "/research");
  const meta = await getRequestAuditMeta();
  const projectHint = String(formData.get("projectId") ?? "").trim() || null;

  const parsed = enrollPatientSchema.safeParse({
    projectId: String(formData.get("projectId") ?? "").trim(),
    email: String(formData.get("email") ?? "").trim(),
    displayName: String(formData.get("displayName") ?? "").trim(),
    subjectCode: String(formData.get("subjectCode") ?? "").trim(),
    initialPassword: String(formData.get("initialPassword") ?? ""),
  });

  if (!parsed.success) {
    researchRedirect(projectHint, "error=enroll-invalid");
  }

  const input = parsed.data;
  const allowed = await assertProjectStaffAccess(session.sub, session.role, input.projectId);
  if (!allowed) {
    researchRedirect(input.projectId, "error=forbidden");
  }

  const existingCode = await prisma.projectMembership.findFirst({
    where: { projectId: input.projectId, subjectCode: input.subjectCode },
    select: { id: true },
  });

  if (existingCode) {
    researchRedirect(input.projectId, "error=subject-code-taken");
  }

  const existingUser = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true, primaryRole: true },
  });

  if (existingUser && existingUser.primaryRole !== UserRole.PATIENT) {
    researchRedirect(input.projectId, "error=email-not-patient");
  }

  if (!existingUser && !input.initialPassword) {
    researchRedirect(input.projectId, "error=password-required");
  }

  const passwordHash = existingUser ? null : await hashPassword(input.initialPassword!);

  await prisma.$transaction(async (tx) => {
    const userId = existingUser
      ? existingUser.id
      : (
          await tx.user.create({
            data: {
              email: input.email,
              displayName: input.displayName,
              passwordHash,
              primaryRole: UserRole.PATIENT,
            },
            select: { id: true },
          })
        ).id;

    const membership = await tx.projectMembership.create({
      data: {
        userId,
        projectId: input.projectId,
        role: MembershipRole.PATIENT,
        subjectCode: input.subjectCode,
        enrollmentStatus: EnrollmentStatus.SCREENING,
      },
    });

    await tx.auditEvent.create({
      data: {
        actorId: session.sub,
        actorRole: session.role,
        action: "research.patient_enrolled",
        entityType: "ProjectMembership",
        entityId: membership.id,
        after: {
          projectId: input.projectId,
          subjectCode: input.subjectCode,
          isExistingUser: Boolean(existingUser),
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
    });
  });

  revalidatePath("/research");
  revalidatePath("/doctor");
  researchRedirect(input.projectId, `enrolled=${encodeURIComponent(input.subjectCode)}`);
}

export async function updateEnrollmentAction(formData: FormData) {
  const session = await requireViewerSession(RESEARCH_ROLES, "/research");
  const meta = await getRequestAuditMeta();
  const projectHint = String(formData.get("projectId") ?? "").trim() || null;

  const parsed = updateEnrollmentSchema.safeParse({
    projectId: String(formData.get("projectId") ?? "").trim(),
    membershipId: String(formData.get("membershipId") ?? "").trim(),
    enrollmentStatus: String(formData.get("enrollmentStatus") ?? "ACTIVE").trim(),
    withdrawalReason: String(formData.get("withdrawalReason") ?? "").trim() || undefined,
    isActive: formData.get("isActive") === "true",
  });

  if (!parsed.success) {
    researchRedirect(projectHint, "error=update-invalid");
  }

  const input = parsed.data;
  const allowed = await assertProjectStaffAccess(session.sub, session.role, input.projectId);
  if (!allowed) {
    researchRedirect(input.projectId, "error=forbidden");
  }

  const membership = await prisma.projectMembership.findFirst({
    where: {
      id: input.membershipId,
      projectId: input.projectId,
      role: MembershipRole.PATIENT,
    },
    include: { user: { select: { id: true, isActive: true } } },
  });

  if (!membership) {
    researchRedirect(input.projectId, "error=forbidden");
  }

  const shouldRevoke = membership.user.isActive && !input.isActive;

  await prisma.$transaction(async (tx) => {
    await tx.projectMembership.update({
      where: { id: membership.id },
      data: {
        enrollmentStatus: input.enrollmentStatus,
        withdrawnAt:
          input.enrollmentStatus === EnrollmentStatus.WITHDRAWN
            ? membership.withdrawnAt ?? new Date()
            : null,
        withdrawalReason:
          input.enrollmentStatus === EnrollmentStatus.WITHDRAWN
            ? input.withdrawalReason ?? null
            : null,
      },
    });

    await tx.user.update({
      where: { id: membership.user.id },
      data: {
        isActive: input.isActive,
        ...(shouldRevoke ? { tokenVersion: { increment: 1 } } : {}),
      },
    });

    await tx.auditEvent.create({
      data: {
        actorId: session.sub,
        actorRole: session.role,
        action: "research.enrollment_updated",
        entityType: "ProjectMembership",
        entityId: membership.id,
        before: {
          enrollmentStatus: membership.enrollmentStatus,
          isActive: membership.user.isActive,
        },
        after: {
          enrollmentStatus: input.enrollmentStatus,
          isActive: input.isActive,
          withdrawalReason: input.withdrawalReason ?? null,
        },
        reason: input.withdrawalReason ?? null,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
    });
  });

  revalidatePath("/research");
  revalidatePath("/doctor");
  researchRedirect(input.projectId, "updated=enrollment");
}

export async function resetPatientPasswordAction(formData: FormData) {
  const session = await requireViewerSession(RESEARCH_ROLES, "/research");
  const meta = await getRequestAuditMeta();
  const projectHint = String(formData.get("projectId") ?? "").trim() || null;

  const parsed = resetPatientPasswordSchema.safeParse({
    projectId: String(formData.get("projectId") ?? "").trim(),
    userId: String(formData.get("userId") ?? "").trim(),
    newPassword: String(formData.get("newPassword") ?? ""),
  });

  if (!parsed.success) {
    researchRedirect(projectHint, "error=password-invalid");
  }

  const input = parsed.data;
  const allowed = await assertProjectStaffAccess(session.sub, session.role, input.projectId);
  if (!allowed) {
    researchRedirect(input.projectId, "error=forbidden");
  }

  const membership = await prisma.projectMembership.findFirst({
    where: {
      userId: input.userId,
      projectId: input.projectId,
      role: MembershipRole.PATIENT,
    },
    select: { id: true, subjectCode: true },
  });

  if (!membership) {
    researchRedirect(input.projectId, "error=forbidden");
  }

  const passwordHash = await hashPassword(input.newPassword);

  await prisma.$transaction([
    prisma.user.update({
      where: { id: input.userId },
      data: {
        passwordHash,
        tokenVersion: { increment: 1 },
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    }),
    prisma.auditEvent.create({
      data: {
        actorId: session.sub,
        actorRole: session.role,
        action: "research.patient_password_reset",
        entityType: "User",
        entityId: input.userId,
        after: { subjectCode: membership.subjectCode, sessionRevoked: true },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
    }),
  ]);

  revalidatePath("/research");
  researchRedirect(input.projectId, "updated=password");
}

export async function updateProjectSettingsAction(formData: FormData) {
  const session = await requireViewerSession(RESEARCH_ROLES, "/research");
  const meta = await getRequestAuditMeta();
  const projectHint = String(formData.get("projectId") ?? "").trim() || null;

  const parsed = updateProjectSettingsSchema.safeParse({
    projectId: String(formData.get("projectId") ?? "").trim(),
    feedbackMode: String(formData.get("feedbackMode") ?? "TREND_7D").trim(),
    allowBackfillDays: Number(formData.get("allowBackfillDays") ?? 7),
    allowSingleFormalPerDay: formData.get("allowSingleFormalPerDay") === "on",
    consentVersion: String(formData.get("consentVersion") ?? "v1.0").trim(),
    consentTitle: String(formData.get("consentTitle") ?? "").trim(),
    consentBody: String(formData.get("consentBody") ?? "").trim(),
  });

  if (!parsed.success) {
    researchRedirect(projectHint, "error=settings-invalid");
  }

  const input = parsed.data;
  const allowed = await assertProjectStaffAccess(session.sub, session.role, input.projectId, true);
  if (!allowed) {
    researchRedirect(input.projectId, "error=owner-required");
  }

  const existing = await prisma.project.findUnique({ where: { id: input.projectId } });
  if (!existing) {
    researchRedirect(input.projectId, "error=forbidden");
  }

  await prisma.$transaction([
    prisma.project.update({
      where: { id: input.projectId },
      data: {
        feedbackMode: input.feedbackMode,
        allowBackfillDays: input.allowBackfillDays,
        allowSingleFormalPerDay: input.allowSingleFormalPerDay,
        consentVersion: input.consentVersion,
        consentTitle: input.consentTitle,
        consentBody: input.consentBody,
      },
    }),
    prisma.auditEvent.create({
      data: {
        actorId: session.sub,
        actorRole: session.role,
        action: "project.settings_updated",
        entityType: "Project",
        entityId: input.projectId,
        before: {
          feedbackMode: existing.feedbackMode,
          allowBackfillDays: existing.allowBackfillDays,
          allowSingleFormalPerDay: existing.allowSingleFormalPerDay,
          consentVersion: existing.consentVersion,
        },
        after: {
          feedbackMode: input.feedbackMode,
          allowBackfillDays: input.allowBackfillDays,
          allowSingleFormalPerDay: input.allowSingleFormalPerDay,
          consentVersion: input.consentVersion,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
    }),
  ]);

  revalidatePath("/research");
  revalidatePath("/patient");
  researchRedirect(input.projectId, "updated=settings");
}
