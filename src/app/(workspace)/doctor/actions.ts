"use server";

import {
  MembershipRole,
  ResponseStatus,
  TreatmentConfirmationStatus,
  UserRole,
} from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getRequestAuditMeta } from "@/lib/auth/rate-limit";
import { requireViewerSession } from "@/lib/auth/server";
import { getInstrumentDefinitionByCode } from "@/lib/instrument-catalog";
import { evaluateInstrumentSubmission } from "@/lib/instrument-scoring";
import { prisma } from "@/lib/prisma";
import {
  parseListField,
  resolveSafetyAlertSchema,
  structuredScaleMetaSchema,
  treatmentReviewSchema,
  validateEntryDateWithinWindow,
} from "@/lib/validation/schemas";

function doctorRedirect(projectId: string | null, query: string): never {
  const prefix = projectId ? `project=${encodeURIComponent(projectId)}&` : "";
  redirect(`/doctor?${prefix}${query}`);
}

export async function reviewTreatmentRecordAction(formData: FormData) {
  const session = await requireViewerSession([UserRole.CLINICIAN], "/doctor");
  const meta = await getRequestAuditMeta();
  const projectHint = String(formData.get("projectId") ?? "").trim() || null;

  const parsed = treatmentReviewSchema.safeParse({
    recordId: String(formData.get("recordId") ?? "").trim(),
    decision: String(formData.get("decision") ?? "CONFIRMED").trim(),
    expectedVersion: Number(formData.get("expectedVersion") ?? 0),
    modality: String(formData.get("modality") ?? "MEDICATION").trim(),
    medicationName: String(formData.get("medicationName") ?? "").trim(),
    singleDose: String(formData.get("singleDose") ?? "").trim(),
    instructions: String(formData.get("instructions") ?? "").trim(),
    adverseEffects: parseListField(String(formData.get("adverseEffects") ?? "")),
    adverseEventSeverity: String(formData.get("adverseEventSeverity") ?? "NONE").trim(),
    notes: String(formData.get("notes") ?? "").trim() || undefined,
    changeReason: String(formData.get("changeReason") ?? "").trim() || undefined,
  });

  if (!parsed.success) {
    doctorRedirect(projectHint, "error=review-invalid");
  }

  const input = parsed.data;
  const confirmationStatus =
    input.decision === "CORRECTED"
      ? TreatmentConfirmationStatus.CORRECTED
      : TreatmentConfirmationStatus.CONFIRMED;

  const txResult = await prisma.$transaction(async (tx) => {
    const existingRecord = await tx.treatmentRecord.findUnique({
      where: { id: input.recordId },
      include: {
        revisions: {
          orderBy: { version: "desc" },
          take: 1,
        },
      },
    });

    if (!existingRecord?.projectId) {
      return { ok: false as const, error: "record-missing", projectId: projectHint };
    }

    const membership = await tx.projectMembership.findFirst({
      where: {
        userId: session.sub,
        projectId: existingRecord.projectId,
        role: MembershipRole.CLINICIAN,
      },
      select: { id: true },
    });

    if (!membership) {
      return { ok: false as const, error: "forbidden", projectId: existingRecord.projectId };
    }

    const currentVersion = existingRecord.revisions[0]?.version ?? 1;
    if (currentVersion !== input.expectedVersion) {
      return { ok: false as const, error: "version-conflict", projectId: existingRecord.projectId };
    }

    const nextVersion = currentVersion + 1;
    const normalizedEffects = input.adverseEffects.length > 0 ? input.adverseEffects : ["无不良反应"];

    await tx.treatmentRecord.update({
      where: { id: input.recordId },
      data: {
        modality: input.modality,
        medicationName: input.medicationName,
        singleDose: input.singleDose,
        instructions: input.instructions,
        notes: input.notes ?? null,
        adverseEffects: normalizedEffects,
        adverseEventSeverity: input.adverseEventSeverity,
        confirmationStatus,
        confirmedById: session.sub,
        confirmedAt: new Date(),
      },
    });

    await tx.treatmentRevision.create({
      data: {
        recordId: input.recordId,
        version: nextVersion,
        editorId: session.sub,
        changeReason: input.changeReason ?? null,
        payload: {
          modality: input.modality,
          medicationName: input.medicationName,
          singleDose: input.singleDose,
          instructions: input.instructions,
          adverseEffects: normalizedEffects,
          adverseEventSeverity: input.adverseEventSeverity,
          notes: input.notes ?? null,
          confirmationStatus,
        },
      },
    });

    await tx.auditEvent.create({
      data: {
        actorId: session.sub,
        actorRole: UserRole.CLINICIAN,
        action: "treatment_record.reviewed",
        entityType: "TreatmentRecord",
        entityId: input.recordId,
        reason: input.changeReason ?? null,
        before: {
          modality: existingRecord.modality,
          medicationName: existingRecord.medicationName,
          singleDose: existingRecord.singleDose,
          instructions: existingRecord.instructions,
          adverseEffects: existingRecord.adverseEffects,
          adverseEventSeverity: existingRecord.adverseEventSeverity,
          notes: existingRecord.notes,
          confirmationStatus: existingRecord.confirmationStatus,
        },
        after: {
          modality: input.modality,
          medicationName: input.medicationName,
          singleDose: input.singleDose,
          instructions: input.instructions,
          adverseEffects: normalizedEffects,
          adverseEventSeverity: input.adverseEventSeverity,
          notes: input.notes ?? null,
          confirmationStatus,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
    });

    return { ok: true as const, projectId: existingRecord.projectId };
  });

  revalidatePath("/doctor");
  revalidatePath("/patient");

  if (!txResult.ok) {
    doctorRedirect(txResult.projectId, `error=${txResult.error}`);
  }
  doctorRedirect(txResult.projectId, "reviewed=1");
}

export async function submitClinicianScaleAction(formData: FormData) {
  const session = await requireViewerSession([UserRole.CLINICIAN], "/doctor");
  const meta = await getRequestAuditMeta();

  const metaParsed = structuredScaleMetaSchema.safeParse({
    projectId: String(formData.get("projectId") ?? "").trim(),
    instrumentCode: String(formData.get("instrumentCode") ?? "").trim(),
    instrumentVersionId: String(formData.get("instrumentVersionId") ?? "").trim(),
    entryDate: String(formData.get("entryDate") ?? "").trim(),
    visitCode: String(formData.get("visitCode") ?? "").trim() || undefined,
    patientId: String(formData.get("patientId") ?? "").trim() || undefined,
  });

  if (!metaParsed.success || !metaParsed.data.patientId) {
    doctorRedirect(String(formData.get("projectId") ?? "").trim() || null, "error=scale-invalid");
  }

  const input = metaParsed.data;
  const targetPatientId = input.patientId!;
  const definition = getInstrumentDefinitionByCode(input.instrumentCode);

  if (!definition || definition.administration !== "CLINICIAN") {
    doctorRedirect(input.projectId, "error=scale-invalid");
  }

  const [clinicianMembership, patientMembership] = await Promise.all([
    prisma.projectMembership.findFirst({
      where: {
        userId: session.sub,
        projectId: input.projectId,
        role: MembershipRole.CLINICIAN,
      },
      select: { id: true },
    }),
    prisma.projectMembership.findFirst({
      where: {
        userId: targetPatientId,
        projectId: input.projectId,
        role: MembershipRole.PATIENT,
      },
      select: { id: true, subjectCode: true },
    }),
  ]);

  if (!clinicianMembership || !patientMembership) {
    doctorRedirect(input.projectId, "error=forbidden");
  }

  const dateCheck = validateEntryDateWithinWindow(input.entryDate, 365);
  if (!dateCheck.ok) {
    doctorRedirect(input.projectId, "error=scale-invalid");
  }

  const activeVersion = await prisma.instrumentVersion.findFirst({
    where: {
      id: input.instrumentVersionId,
      isActive: true,
      instrument: { code: definition.code, projectId: input.projectId },
    },
    select: { id: true },
  });

  if (!activeVersion) {
    doctorRedirect(input.projectId, "error=instrument-stale");
  }

  const rawAnswers: Record<string, unknown> = {};
  for (const section of definition.sections) {
    for (const item of section.items) {
      rawAnswers[item.code] = formData.get(item.code);
    }
  }

  const evaluation = evaluateInstrumentSubmission(definition, rawAnswers);
  if (!evaluation.ok) {
    doctorRedirect(input.projectId, "error=scale-invalid");
  }

  await prisma.$transaction(async (tx) => {
    const response = await tx.scaleResponse.create({
      data: {
        patientId: targetPatientId,
        projectId: input.projectId,
        instrumentVersionId: activeVersion.id,
        entryDate: dateCheck.date,
        status: ResponseStatus.FORMAL,
        isBackfilled: dateCheck.isBackfilled,
        totalScore: evaluation.result.totalScore,
        subscaleScores: evaluation.result.subscaleScores,
        visitCode: input.visitCode ?? null,
      },
    });

    await tx.scaleResponseRevision.create({
      data: {
        responseId: response.id,
        versionNumber: 1,
        answers: evaluation.result.normalizedAnswers,
        totalScore: evaluation.result.totalScore,
        subscaleScores: evaluation.result.subscaleScores,
        editorId: session.sub,
      },
    });

    for (const trigger of evaluation.result.safetyTriggers) {
      await tx.safetyAlert.create({
        data: {
          patientId: targetPatientId,
          projectId: input.projectId,
          sourceType: "ScaleResponse",
          sourceId: response.id,
          triggerRule: trigger.ruleCode,
          severity: trigger.severity,
          summary: `${patientMembership.subjectCode ?? targetPatientId}：${trigger.summary}`,
        },
      });
    }

    await tx.auditEvent.create({
      data: {
        actorId: session.sub,
        actorRole: UserRole.CLINICIAN,
        action: "clinician_scale.created",
        entityType: "ScaleResponse",
        entityId: response.id,
        after: {
          instrumentCode: definition.code,
          subjectCode: patientMembership.subjectCode,
          totalScore: evaluation.result.totalScore,
          subscaleScores: evaluation.result.subscaleScores,
          visitCode: input.visitCode ?? null,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
    });
  });

  revalidatePath("/doctor");
  revalidatePath("/research");
  doctorRedirect(
    input.projectId,
    `scaleSaved=${encodeURIComponent(definition.code)}&score=${evaluation.result.totalScore}`,
  );
}

export async function resolveSafetyAlertAction(formData: FormData) {
  const session = await requireViewerSession([UserRole.CLINICIAN], "/doctor");
  const meta = await getRequestAuditMeta();
  const projectHint = String(formData.get("projectId") ?? "").trim() || null;

  const parsed = resolveSafetyAlertSchema.safeParse({
    alertId: String(formData.get("alertId") ?? "").trim(),
    status: String(formData.get("status") ?? "ACKNOWLEDGED").trim(),
    resolutionNote: String(formData.get("resolutionNote") ?? "").trim(),
  });

  if (!parsed.success) {
    doctorRedirect(projectHint, "error=alert-invalid");
  }

  const input = parsed.data;
  const alert = await prisma.safetyAlert.findUnique({ where: { id: input.alertId } });
  if (!alert) {
    doctorRedirect(projectHint, "error=record-missing");
  }

  const membership = await prisma.projectMembership.findFirst({
    where: {
      userId: session.sub,
      projectId: alert.projectId,
      role: MembershipRole.CLINICIAN,
    },
    select: { id: true },
  });

  if (!membership) {
    doctorRedirect(alert.projectId, "error=forbidden");
  }

  await prisma.$transaction([
    prisma.safetyAlert.update({
      where: { id: alert.id },
      data: {
        status: input.status,
        resolvedById: session.sub,
        resolvedAt: new Date(),
        resolutionNote: input.resolutionNote,
      },
    }),
    prisma.auditEvent.create({
      data: {
        actorId: session.sub,
        actorRole: UserRole.CLINICIAN,
        action: "safety_alert.updated",
        entityType: "SafetyAlert",
        entityId: alert.id,
        before: { status: alert.status },
        after: { status: input.status, resolutionNote: input.resolutionNote },
        reason: input.resolutionNote,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
    }),
  ]);

  revalidatePath("/doctor");
  revalidatePath("/research");
  doctorRedirect(alert.projectId, "alertUpdated=1");
}
