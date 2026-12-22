"use server";

import {
  AdverseEventSeverity,
  MembershipRole,
  Prisma,
  ResponseStatus,
  UserRole,
} from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getRequestAuditMeta } from "@/lib/auth/rate-limit";
import { requireViewerSession } from "@/lib/auth/server";
import {
  dailyInstrumentDefinition,
  getInstrumentDefinitionByCode,
} from "@/lib/instrument-catalog";
import { evaluateInstrumentSubmission } from "@/lib/instrument-scoring";
import { prisma } from "@/lib/prisma";
import {
  dailyResponseMetaSchema,
  parseListField,
  signConsentSchema,
  structuredScaleMetaSchema,
  treatmentSubmitSchema,
  validateEntryDateWithinWindow,
} from "@/lib/validation/schemas";

function parseBoolean(value: FormDataEntryValue | null) {
  return value === "on" || value === "true";
}

function parseJsonStringArray(raw: FormDataEntryValue | null): string[] {
  if (typeof raw !== "string" || !raw.trim()) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
      : [];
  } catch {
    return [];
  }
}

function patientRedirect(projectId: string | null, query: string): never {
  const prefix = projectId ? `project=${encodeURIComponent(projectId)}&` : "";
  redirect(`/patient?${prefix}${query}`);
}

export async function signConsentAction(formData: FormData) {
  const session = await requireViewerSession([UserRole.PATIENT], "/patient");
  const meta = await getRequestAuditMeta();

  const parsed = signConsentSchema.safeParse({
    projectId: String(formData.get("projectId") ?? "").trim(),
    consentVersion: String(formData.get("consentVersion") ?? "").trim(),
    agreedStudy: parseBoolean(formData.get("agreedStudy")),
    agreedSensitiveData: parseBoolean(formData.get("agreedSensitiveData")),
  });

  if (!parsed.success) {
    patientRedirect(String(formData.get("projectId") ?? "").trim() || null, "error=consent-required");
  }

  const { projectId, consentVersion } = parsed.data;

  const membership = await prisma.projectMembership.findFirst({
    where: { userId: session.sub, projectId, role: MembershipRole.PATIENT },
    include: { project: { select: { consentVersion: true } } },
  });

  if (!membership || membership.project.consentVersion !== consentVersion) {
    patientRedirect(projectId, "error=forbidden");
  }

  await prisma.$transaction(async (tx) => {
    await tx.consentRecord.upsert({
      where: {
        userId_projectId_consentVersion: {
          userId: session.sub,
          projectId,
          consentVersion,
        },
      },
      update: {
        agreedSensitiveData: true,
        revokedAt: null,
        signedAt: new Date(),
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      create: {
        userId: session.sub,
        projectId,
        consentVersion,
        agreedSensitiveData: true,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
    });

    await tx.auditEvent.create({
      data: {
        actorId: session.sub,
        actorRole: UserRole.PATIENT,
        action: "consent.signed",
        entityType: "Project",
        entityId: projectId,
        after: { consentVersion, agreedSensitiveData: true },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
    });
  });

  revalidatePath("/patient");
  revalidatePath("/research");
  patientRedirect(projectId, "submitted=consent-signed");
}

export async function submitDailyResponseAction(formData: FormData) {
  const session = await requireViewerSession([UserRole.PATIENT], "/patient");
  const meta = await getRequestAuditMeta();

  const rawDuration = String(formData.get("episodeDurationMinutes") ?? "").trim();
  const parsedDuration =
    rawDuration === "" ? null : /^\d+$/.test(rawDuration) ? Number(rawDuration) : NaN;

  const metaParsed = dailyResponseMetaSchema.safeParse({
    projectId: String(formData.get("projectId") ?? "").trim(),
    instrumentVersionId: String(formData.get("instrumentVersionId") ?? "").trim(),
    entryDate: String(formData.get("entryDate") ?? "").trim(),
    status:
      String(formData.get("status") ?? "FORMAL") === "SUPPLEMENTARY"
        ? ResponseStatus.SUPPLEMENTARY
        : ResponseStatus.FORMAL,
    reusesPreviousAnswers: parseBoolean(formData.get("reusesPreviousAnswers")),
    confirmMedicationsUnchanged: parseBoolean(formData.get("confirmMedicationsUnchanged")),
    triggerTags: parseJsonStringArray(formData.get("triggerTagsJson")),
    episodeDurationMinutes: parsedDuration,
  });

  if (!metaParsed.success) {
    patientRedirect(String(formData.get("projectId") ?? "").trim() || null, "error=invalid-input");
  }

  const input = metaParsed.data;

  const membership = await prisma.projectMembership.findFirst({
    where: {
      userId: session.sub,
      projectId: input.projectId,
      role: MembershipRole.PATIENT,
    },
    include: {
      project: {
        select: {
          id: true,
          consentVersion: true,
          allowBackfillDays: true,
          allowSingleFormalPerDay: true,
        },
      },
    },
  });

  if (!membership) {
    patientRedirect(input.projectId, "error=forbidden");
  }

  const consent = await prisma.consentRecord.findFirst({
    where: {
      userId: session.sub,
      projectId: membership.project.id,
      consentVersion: membership.project.consentVersion,
      revokedAt: null,
    },
    select: { id: true },
  });

  if (!consent) {
    patientRedirect(membership.project.id, "error=consent-required");
  }

  const dateCheck = validateEntryDateWithinWindow(
    input.entryDate,
    membership.project.allowBackfillDays,
  );
  if (!dateCheck.ok) {
    patientRedirect(membership.project.id, `error=${dateCheck.error}`);
  }

  const activeDailyVersion = await prisma.instrumentVersion.findFirst({
    where: {
      isActive: true,
      instrument: {
        code: dailyInstrumentDefinition.code,
        projectId: membership.project.id,
      },
    },
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
    select: { id: true },
  });

  if (!activeDailyVersion) {
    patientRedirect(membership.project.id, "error=instrument-missing");
  }

  if (input.instrumentVersionId !== activeDailyVersion.id) {
    patientRedirect(membership.project.id, "error=instrument-stale");
  }

  const rawAnswers: Record<string, unknown> = {};
  for (const section of dailyInstrumentDefinition.sections) {
    for (const item of section.items) {
      rawAnswers[item.code] = formData.get(item.code);
    }
  }

  const evaluation = evaluateInstrumentSubmission(dailyInstrumentDefinition, rawAnswers);
  if (!evaluation.ok) {
    patientRedirect(membership.project.id, "error=invalid-score");
  }

  const dayStart = new Date(`${input.entryDate}T00:00:00+08:00`);
  const dayEnd = new Date(`${input.entryDate}T23:59:59.999+08:00`);

  let effectiveStatus = input.status;

  await prisma.$transaction(async (tx) => {
    if (membership.project.allowSingleFormalPerDay && effectiveStatus === ResponseStatus.FORMAL) {
      const existingFormal = await tx.scaleResponse.findFirst({
        where: {
          patientId: session.sub,
          projectId: membership.project.id,
          status: ResponseStatus.FORMAL,
          entryDate: { gte: dayStart, lte: dayEnd },
          instrumentVersion: {
            instrument: { code: dailyInstrumentDefinition.code },
          },
        },
        select: { id: true },
      });

      if (existingFormal) {
        effectiveStatus = ResponseStatus.SUPPLEMENTARY;
      }
    }

    const response = await tx.scaleResponse.create({
      data: {
        patientId: session.sub,
        projectId: membership.project.id,
        instrumentVersionId: activeDailyVersion.id,
        entryDate: dateCheck.date,
        status: effectiveStatus,
        isBackfilled: dateCheck.isBackfilled,
        reusesPreviousAnswers: input.reusesPreviousAnswers,
        totalScore: evaluation.result.totalScore,
        triggerTags: input.triggerTags.length > 0 ? input.triggerTags : Prisma.JsonNull,
        episodeDurationMinutes: input.episodeDurationMinutes ?? null,
      },
    });

    await tx.scaleResponseRevision.create({
      data: {
        responseId: response.id,
        versionNumber: 1,
        answers: evaluation.result.normalizedAnswers,
        totalScore: evaluation.result.totalScore,
        editorId: session.sub,
      },
    });

    if (input.confirmMedicationsUnchanged) {
      await tx.treatmentRecord.updateMany({
        where: {
          patientId: session.sub,
          projectId: membership.project.id,
          isCurrent: true,
        },
        data: { lastConfirmedUnchangedAt: new Date() },
      });
    }

    await tx.auditEvent.create({
      data: {
        actorId: session.sub,
        actorRole: UserRole.PATIENT,
        action: "scale_response.created",
        entityType: "ScaleResponse",
        entityId: response.id,
        after: {
          instrumentCode: dailyInstrumentDefinition.code,
          totalScore: evaluation.result.totalScore,
          status: effectiveStatus,
          isBackfilled: dateCheck.isBackfilled,
          reusesPreviousAnswers: input.reusesPreviousAnswers,
          confirmMedicationsUnchanged: input.confirmMedicationsUnchanged,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
    });
  });

  revalidatePath("/patient");
  revalidatePath("/doctor");
  revalidatePath("/research");
  patientRedirect(
    membership.project.id,
    effectiveStatus !== input.status
      ? "submitted=daily-downgraded"
      : "submitted=daily-response",
  );
}

export async function submitScaleResponseAction(formData: FormData) {
  const session = await requireViewerSession([UserRole.PATIENT], "/patient");
  const meta = await getRequestAuditMeta();

  const metaParsed = structuredScaleMetaSchema.safeParse({
    projectId: String(formData.get("projectId") ?? "").trim(),
    instrumentCode: String(formData.get("instrumentCode") ?? "").trim(),
    instrumentVersionId: String(formData.get("instrumentVersionId") ?? "").trim(),
    entryDate: String(formData.get("entryDate") ?? "").trim(),
    visitCode: String(formData.get("visitCode") ?? "").trim() || undefined,
  });

  if (!metaParsed.success) {
    patientRedirect(String(formData.get("projectId") ?? "").trim() || null, "error=invalid-input");
  }

  const input = metaParsed.data;
  const definition = getInstrumentDefinitionByCode(input.instrumentCode);
  if (!definition || definition.administration !== "SELF" || definition.code === "CDS_STATE_DAILY") {
    patientRedirect(input.projectId, "error=instrument-missing");
  }

  const membership = await prisma.projectMembership.findFirst({
    where: {
      userId: session.sub,
      projectId: input.projectId,
      role: MembershipRole.PATIENT,
    },
    include: {
      project: { select: { id: true, consentVersion: true } },
    },
  });

  if (!membership) {
    patientRedirect(input.projectId, "error=forbidden");
  }

  const consent = await prisma.consentRecord.findFirst({
    where: {
      userId: session.sub,
      projectId: membership.project.id,
      consentVersion: membership.project.consentVersion,
      revokedAt: null,
    },
    select: { id: true },
  });

  if (!consent) {
    patientRedirect(membership.project.id, "error=consent-required");
  }

  const dateCheck = validateEntryDateWithinWindow(input.entryDate, 365);
  if (!dateCheck.ok) {
    patientRedirect(membership.project.id, `error=${dateCheck.error}`);
  }

  const activeVersion = await prisma.instrumentVersion.findFirst({
    where: {
      isActive: true,
      id: input.instrumentVersionId,
      instrument: {
        code: definition.code,
        projectId: membership.project.id,
      },
    },
    select: { id: true },
  });

  if (!activeVersion) {
    patientRedirect(membership.project.id, "error=instrument-stale");
  }

  const rawAnswers: Record<string, unknown> = {};
  for (const section of definition.sections) {
    for (const item of section.items) {
      if (item.responseMode === "dual_choice") {
        rawAnswers[`${item.code}_freq`] = formData.get(`${item.code}_freq`);
        rawAnswers[`${item.code}_dur`] = formData.get(`${item.code}_dur`);
      } else {
        rawAnswers[item.code] = formData.get(item.code);
      }
    }
  }

  const evaluation = evaluateInstrumentSubmission(definition, rawAnswers);
  if (!evaluation.ok) {
    patientRedirect(membership.project.id, "error=invalid-score");
  }

  const hasCrisis = evaluation.result.safetyTriggers.length > 0;

  await prisma.$transaction(async (tx) => {
    const response = await tx.scaleResponse.create({
      data: {
        patientId: session.sub,
        projectId: membership.project.id,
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
          patientId: session.sub,
          projectId: membership.project.id,
          sourceType: "ScaleResponse",
          sourceId: response.id,
          triggerRule: trigger.ruleCode,
          severity: trigger.severity,
          summary: trigger.summary,
        },
      });
    }

    await tx.auditEvent.create({
      data: {
        actorId: session.sub,
        actorRole: UserRole.PATIENT,
        action: "scale_response.created",
        entityType: "ScaleResponse",
        entityId: response.id,
        after: {
          instrumentCode: definition.code,
          totalScore: evaluation.result.totalScore,
          subscaleScores: evaluation.result.subscaleScores,
          visitCode: input.visitCode ?? null,
          safetyAlertTriggered: hasCrisis,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
    });
  });

  revalidatePath("/patient");
  revalidatePath("/doctor");
  revalidatePath("/research");
  patientRedirect(
    membership.project.id,
    hasCrisis
      ? `submitted=scale&scale=${encodeURIComponent(definition.code)}&crisis=1`
      : `submitted=scale&scale=${encodeURIComponent(definition.code)}`,
  );
}

export async function submitTreatmentRecordAction(formData: FormData) {
  const session = await requireViewerSession([UserRole.PATIENT], "/patient");
  const meta = await getRequestAuditMeta();

  const presetEffects = parseJsonStringArray(formData.get("presetAdverseEffectsJson"));
  const customEffects = parseListField(String(formData.get("adverseEffectsCustom") ?? ""));
  const combinedEffects = Array.from(
    new Set(
      [...presetEffects, ...customEffects].filter(
        (effect) => effect !== "无不良反应" || (presetEffects.length === 1 && customEffects.length === 0),
      ),
    ),
  );

  const parsed = treatmentSubmitSchema.safeParse({
    projectId: String(formData.get("projectId") ?? "").trim(),
    modality: String(formData.get("modality") ?? "MEDICATION").trim(),
    medicationName: String(formData.get("medicationName") ?? "").trim(),
    singleDose: String(formData.get("singleDose") ?? "").trim(),
    instructions: String(formData.get("instructions") ?? "").trim(),
    adverseEffects: combinedEffects.length > 0 ? combinedEffects : ["无不良反应"],
    adverseEventSeverity: String(formData.get("adverseEventSeverity") ?? "NONE").trim(),
    notes: String(formData.get("notes") ?? "").trim() || undefined,
  });

  if (!parsed.success) {
    patientRedirect(String(formData.get("projectId") ?? "").trim() || null, "error=treatment-invalid");
  }

  const input = parsed.data;

  const membership = await prisma.projectMembership.findFirst({
    where: {
      userId: session.sub,
      projectId: input.projectId,
      role: MembershipRole.PATIENT,
    },
    include: {
      project: { select: { id: true, consentVersion: true } },
    },
  });

  if (!membership) {
    patientRedirect(input.projectId, "error=forbidden");
  }

  const consent = await prisma.consentRecord.findFirst({
    where: {
      userId: session.sub,
      projectId: membership.project.id,
      consentVersion: membership.project.consentVersion,
      revokedAt: null,
    },
    select: { id: true },
  });

  if (!consent) {
    patientRedirect(membership.project.id, "error=consent-required");
  }

  const isSae = input.adverseEventSeverity === AdverseEventSeverity.SAE;

  await prisma.$transaction(async (tx) => {
    const record = await tx.treatmentRecord.create({
      data: {
        patientId: session.sub,
        projectId: input.projectId,
        modality: input.modality,
        medicationName: input.medicationName,
        singleDose: input.singleDose,
        instructions: input.instructions,
        adverseEffects: input.adverseEffects,
        adverseEventSeverity: input.adverseEventSeverity,
        notes: input.notes ?? null,
      },
    });

    await tx.treatmentRevision.create({
      data: {
        recordId: record.id,
        version: 1,
        editorId: session.sub,
        payload: {
          modality: input.modality,
          medicationName: input.medicationName,
          singleDose: input.singleDose,
          instructions: input.instructions,
          adverseEffects: input.adverseEffects,
          adverseEventSeverity: input.adverseEventSeverity,
          notes: input.notes ?? null,
        },
      },
    });

    if (isSae) {
      await tx.safetyAlert.create({
        data: {
          patientId: session.sub,
          projectId: input.projectId,
          sourceType: "TreatmentRecord",
          sourceId: record.id,
          triggerRule: "TREATMENT_SAE",
          severity: "CRITICAL",
          summary: `患者上报严重不良事件 (SAE)：${input.medicationName}，不良反应：${input.adverseEffects.join("、")}`,
        },
      });
    }

    await tx.auditEvent.create({
      data: {
        actorId: session.sub,
        actorRole: UserRole.PATIENT,
        action: "treatment_record.created",
        entityType: "TreatmentRecord",
        entityId: record.id,
        after: {
          modality: input.modality,
          medicationName: input.medicationName,
          singleDose: input.singleDose,
          instructions: input.instructions,
          adverseEffects: input.adverseEffects,
          adverseEventSeverity: input.adverseEventSeverity,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
    });
  });

  revalidatePath("/patient");
  revalidatePath("/doctor");
  patientRedirect(
    input.projectId,
    isSae ? "submitted=treatment-sae&crisis=1" : "submitted=treatment-record",
  );
}
