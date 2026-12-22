import "server-only";

import {
  InstrumentAdministration,
  MembershipRole,
  PatientFeedbackMode,
  Prisma,
  ResponseStatus,
  SafetyAlertStatus,
  UserRole,
} from "@prisma/client";

import { diffCalendarDays, getShanghaiDateString } from "@/lib/date-utils";
import {
  clinicianRatedScaleCards,
  selfRatedScaleCards,
} from "@/lib/instrument-catalog";
import { prisma } from "@/lib/prisma";

type JsonRecord = Record<string, unknown>;

type AggregatedPatientStatRow = {
  patientId: string;
  lastDailyDate: Date | null;
  recent7dDailyCount: bigint | number;
  completedScaleCodes: string[] | null;
};

function asJsonRecord(value: Prisma.JsonValue | null): JsonRecord | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  return value as JsonRecord;
}

function getStringArray(value: Prisma.JsonValue | null): string[] {
  if (Array.isArray(value) && value.every((item) => typeof item === "string")) {
    return value;
  }
  return [];
}

function mapAnswers(answers: Prisma.JsonValue | null): Record<string, number> | null {
  const record = asJsonRecord(answers);
  if (!record) {
    return null;
  }
  return Object.fromEntries(
    Object.entries(record)
      .map(([key, value]) => [key, Number(value)])
      .filter(([, value]) => Number.isFinite(value)),
  );
}

function mapSubscaleScores(value: Prisma.JsonValue | null): Record<string, number> | null {
  const record = asJsonRecord(value);
  if (!record) {
    return null;
  }
  const entries = Object.entries(record)
    .map(([key, v]) => [key, Number(v)] as const)
    .filter(([, v]) => Number.isFinite(v));
  return entries.length > 0 ? Object.fromEntries(entries) : null;
}

function describeResponseMeta(response: {
  status: ResponseStatus;
  isBackfilled: boolean;
  reusesPreviousAnswers: boolean;
  triggerTags: Prisma.JsonValue | null;
}) {
  const parts = [response.status === ResponseStatus.FORMAL ? "正式记录" : "补充记录"];
  if (response.isBackfilled) {
    parts.push("补录");
  }
  if (response.reusesPreviousAnswers) {
    parts.push("导入上一份答案");
  }
  const tags = getStringArray(response.triggerTags);
  if (tags.length > 0) {
    parts.push(`诱因: ${tags.slice(0, 3).join("/")}`);
  }
  return parts.join(" · ");
}

export async function getPatientWorkspaceData(userId: string, selectedProjectId?: string) {
  const memberships = await prisma.projectMembership.findMany({
    where: { userId, role: MembershipRole.PATIENT },
    select: {
      subjectCode: true,
      enrollmentStatus: true,
      projectId: true,
      project: {
        select: {
          id: true,
          title: true,
          description: true,
          feedbackMode: true,
          allowBackfillDays: true,
          allowSingleFormalPerDay: true,
          consentVersion: true,
          consentTitle: true,
          consentBody: true,
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  const activeMembership =
    (selectedProjectId
      ? memberships.find((item) => item.projectId === selectedProjectId)
      : undefined) ??
    memberships[0] ??
    null;

  const project = activeMembership?.project ?? null;

  // Early return: avoid issuing any dummy queries when patient has no assigned project
  if (!project) {
    return {
      projects: [],
      activeProject: null,
      subjectCode: null,
      enrollmentStatus: null,
      hasSignedConsent: false,
      consentSignedAt: null,
      dailyInstrumentVersionId: null,
      dailyInstrumentVersionLabel: null,
      submittedToday: false,
      latestResponse: null,
      previousAnswers: null,
      trendValues: [],
      history: [],
      treatments: [],
      availableSelfScales: [],
    };
  }

  const projectId = project.id;
  const trendTake = project.feedbackMode === PatientFeedbackMode.TREND_30D ? 30 : 7;
  const selfCodes = selfRatedScaleCards.map((item) => item.code);

  const [dailyVersion, responses, treatmentRecords, selfInstruments, consentRecord, allSelfResponses] =
    await Promise.all([
      prisma.instrumentVersion.findFirst({
        where: {
          isActive: true,
          instrument: { code: "CDS_STATE_DAILY", projectId },
        },
        orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
        select: { id: true, versionLabel: true },
      }),
      // Fetch lightweight rows only (no nested 22-item revision JSON blobs for all 7/30 rows)
      prisma.scaleResponse.findMany({
        where: {
          patientId: userId,
          projectId,
          instrumentVersion: {
            instrument: { code: "CDS_STATE_DAILY" },
          },
        },
        select: {
          id: true,
          entryDate: true,
          status: true,
          isBackfilled: true,
          reusesPreviousAnswers: true,
          totalScore: true,
          triggerTags: true,
          episodeDurationMinutes: true,
        },
        orderBy: { entryDate: "desc" },
        take: trendTake,
      }),
      prisma.treatmentRecord.findMany({
        where: { patientId: userId, projectId },
        select: {
          id: true,
          modality: true,
          medicationName: true,
          singleDose: true,
          instructions: true,
          notes: true,
          adverseEffects: true,
          adverseEventSeverity: true,
          confirmationStatus: true,
          confirmedAt: true,
          lastConfirmedUnchangedAt: true,
          updatedAt: true,
          confirmedBy: { select: { displayName: true } },
        },
        orderBy: { updatedAt: "desc" },
        take: 10,
      }),
      prisma.instrument.findMany({
        where: {
          code: { in: selfCodes },
          administration: InstrumentAdministration.SELF,
          projectId,
        },
        select: {
          code: true,
          title: true,
          versions: {
            where: { isActive: true },
            orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
            take: 1,
            select: { id: true, versionLabel: true },
          },
        },
        orderBy: { code: "asc" },
      }),
      prisma.consentRecord.findFirst({
        where: {
          userId,
          projectId,
          consentVersion: project.consentVersion,
          revokedAt: null,
        },
        select: { signedAt: true },
      }),
      prisma.scaleResponse.findMany({
        where: {
          patientId: userId,
          projectId,
          instrumentVersion: {
            instrument: { code: { in: selfCodes } },
          },
        },
        select: {
          entryDate: true,
          totalScore: true,
          subscaleScores: true,
          instrumentVersion: {
            select: {
              instrument: { select: { code: true } },
            },
          },
        },
        orderBy: { entryDate: "desc" },
        take: 20,
      }),
    ]);

  const latestResponse = responses[0] ?? null;
  const latestRevision = latestResponse
    ? await prisma.scaleResponseRevision.findFirst({
        where: { responseId: latestResponse.id },
        orderBy: { versionNumber: "desc" },
        select: { answers: true },
      })
    : null;
  const previousAnswers = mapAnswers(latestRevision?.answers ?? null);

  const todayYmd = getShanghaiDateString();
  const submittedToday = responses.some((entry) => getShanghaiDateString(entry.entryDate) === todayYmd);

  const lastSelfSubmissionByCode = new Map<
    string,
    { entryDate: Date; totalScore: number | null; subscaleScores: Record<string, number> | null }
  >();
  for (const row of allSelfResponses) {
    const code = row.instrumentVersion.instrument.code;
    if (!lastSelfSubmissionByCode.has(code)) {
      lastSelfSubmissionByCode.set(code, {
        entryDate: row.entryDate,
        totalScore: row.totalScore,
        subscaleScores: mapSubscaleScores(row.subscaleScores),
      });
    }
  }

  return {
    projects: memberships.map((item) => ({
      id: item.project.id,
      title: item.project.title,
    })),
    activeProject: project,
    subjectCode: activeMembership?.subjectCode ?? null,
    enrollmentStatus: activeMembership?.enrollmentStatus ?? null,
    hasSignedConsent: Boolean(consentRecord),
    consentSignedAt: consentRecord?.signedAt ?? null,
    dailyInstrumentVersionId: dailyVersion?.id ?? null,
    dailyInstrumentVersionLabel: dailyVersion?.versionLabel ?? null,
    submittedToday,
    latestResponse: latestResponse
      ? {
          id: latestResponse.id,
          totalScore: latestResponse.totalScore,
          entryDate: latestResponse.entryDate,
          meta: describeResponseMeta(latestResponse),
        }
      : null,
    previousAnswers,
    trendValues: responses
      .slice()
      .reverse()
      .map((entry) => Number(entry.totalScore ?? 0)),
    history: responses.map((entry) => ({
      id: entry.id,
      entryDate: entry.entryDate,
      totalScore: entry.totalScore,
      meta: describeResponseMeta(entry),
      episodeDurationMinutes: entry.episodeDurationMinutes,
    })),
    treatments: treatmentRecords.map((record) => ({
      id: record.id,
      modality: record.modality,
      medicationName: record.medicationName,
      singleDose: record.singleDose,
      instructions: record.instructions,
      notes: record.notes,
      adverseEffectsText: getStringArray(record.adverseEffects).join("，") || "无不良反应",
      adverseEventSeverity: record.adverseEventSeverity,
      confirmationStatus: record.confirmationStatus,
      confirmedAt: record.confirmedAt,
      confirmedByName: record.confirmedBy?.displayName ?? null,
      lastConfirmedUnchangedAt: record.lastConfirmedUnchangedAt,
      updatedAt: record.updatedAt,
    })),
    availableSelfScales: selfInstruments
      .filter((inst) => inst.versions[0]?.id)
      .map((inst) => ({
        code: inst.code,
        title: inst.title,
        versionId: inst.versions[0].id,
        versionLabel: inst.versions[0].versionLabel,
        lastSubmission: lastSelfSubmissionByCode.get(inst.code) ?? null,
      })),
  };
}

export async function getDoctorWorkspaceData(userId: string, selectedProjectId?: string) {
  const memberships = await prisma.projectMembership.findMany({
    where: {
      userId,
      role: MembershipRole.CLINICIAN,
    },
    select: {
      projectId: true,
      project: { select: { id: true, title: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  const activeMembership =
    (selectedProjectId
      ? memberships.find((item) => item.projectId === selectedProjectId)
      : undefined) ??
    memberships[0] ??
    null;

  const project = activeMembership?.project ?? null;

  // Early return: never fire unbounded or dummy queries when clinician has no assigned project
  if (!project) {
    return {
      projects: [],
      activeProject: null,
      openSafetyAlerts: [],
      pendingRecords: [],
      recentResponses: [],
      enrolledPatients: [],
      clinicianScales: [],
    };
  }

  const projectId = project.id;

  const [patientMemberships, pendingRecords, recentResponses, clinicianInstruments, openAlerts] =
    await Promise.all([
      prisma.projectMembership.findMany({
        where: { projectId, role: MembershipRole.PATIENT },
        select: {
          userId: true,
          subjectCode: true,
          enrollmentStatus: true,
        },
        orderBy: { subjectCode: "asc" },
      }),
      prisma.treatmentRecord.findMany({
        where: {
          projectId,
          confirmationStatus: { in: ["PENDING", "CORRECTED"] },
        },
        select: {
          id: true,
          patientId: true,
          modality: true,
          medicationName: true,
          singleDose: true,
          instructions: true,
          notes: true,
          adverseEffects: true,
          adverseEventSeverity: true,
          confirmationStatus: true,
          updatedAt: true,
          revisions: {
            orderBy: { version: "desc" },
            take: 1,
            select: { version: true },
          },
        },
        orderBy: [{ confirmationStatus: "asc" }, { updatedAt: "desc" }],
        take: 20,
      }),
      prisma.scaleResponse.findMany({
        where: { projectId },
        select: {
          id: true,
          patientId: true,
          entryDate: true,
          totalScore: true,
          subscaleScores: true,
          status: true,
          isBackfilled: true,
          instrumentVersion: {
            select: {
              instrument: { select: { code: true } },
            },
          },
        },
        orderBy: { entryDate: "desc" },
        take: 12,
      }),
      prisma.instrument.findMany({
        where: {
          code: { in: clinicianRatedScaleCards.map((item) => item.code) },
          administration: InstrumentAdministration.CLINICIAN,
          projectId,
        },
        select: {
          code: true,
          title: true,
          versions: {
            where: { isActive: true },
            orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
            take: 1,
            select: { id: true, versionLabel: true },
          },
        },
        orderBy: { code: "asc" },
      }),
      prisma.safetyAlert.findMany({
        where: {
          projectId,
          status: { in: [SafetyAlertStatus.OPEN, SafetyAlertStatus.ACKNOWLEDGED] },
        },
        select: {
          id: true,
          patientId: true,
          severity: true,
          status: true,
          triggerRule: true,
          summary: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
    ]);

  // Single O(1) subjectCode lookup map (avoids 3 duplicate nested patient.memberships joins)
  const subjectCodeByUser = new Map(
    patientMemberships.map((m) => [m.userId, m.subjectCode ?? `SUBJ-${m.userId.slice(-6)}`]),
  );
  const resolveSubjectCode = (patientId: string) =>
    subjectCodeByUser.get(patientId) ?? `SUBJ-${patientId.slice(-6)}`;

  return {
    projects: memberships.map((item) => ({
      id: item.project.id,
      title: item.project.title,
    })),
    activeProject: project,
    openSafetyAlerts: openAlerts.map((alert) => ({
      id: alert.id,
      subjectCode: resolveSubjectCode(alert.patientId),
      severity: alert.severity,
      status: alert.status,
      triggerRule: alert.triggerRule,
      summary: alert.summary,
      createdAt: alert.createdAt,
    })),
    pendingRecords: pendingRecords.map((record) => {
      const effects = getStringArray(record.adverseEffects);
      return {
        id: record.id,
        subjectCode: resolveSubjectCode(record.patientId),
        projectTitle: project.title,
        modality: record.modality,
        medicationName: record.medicationName,
        singleDose: record.singleDose,
        instructions: record.instructions,
        notes: record.notes,
        adverseEffects: effects,
        adverseEffectsText: effects.join("，") || "无不良反应",
        adverseEventSeverity: record.adverseEventSeverity,
        confirmationStatus: record.confirmationStatus,
        latestVersion: record.revisions[0]?.version ?? 1,
        updatedAt: record.updatedAt,
      };
    }),
    recentResponses: recentResponses.map((response) => ({
      id: response.id,
      subjectCode: resolveSubjectCode(response.patientId),
      instrumentCode: response.instrumentVersion.instrument.code,
      entryDate: response.entryDate,
      totalScore: response.totalScore,
      subscaleScores: mapSubscaleScores(response.subscaleScores),
      status: response.status,
      isBackfilled: response.isBackfilled,
    })),
    enrolledPatients: patientMemberships.map((m) => ({
      userId: m.userId,
      subjectCode: m.subjectCode ?? `SUBJ-${m.userId.slice(-6)}`,
      enrollmentStatus: m.enrollmentStatus,
    })),
    clinicianScales: clinicianInstruments
      .filter((inst) => inst.versions[0]?.id)
      .map((inst) => ({
        code: inst.code,
        title: inst.title,
        versionId: inst.versions[0].id,
        versionLabel: inst.versions[0].versionLabel,
      })),
  };
}

export async function getResearchWorkspaceData(
  userId: string,
  role: UserRole,
  selectedProjectId?: string,
) {
  const isPlatformAdmin = role === UserRole.PLATFORM_ADMIN;

  const projectList = isPlatformAdmin
    ? (
        await prisma.project.findMany({
          select: {
            id: true,
            title: true,
            description: true,
            feedbackMode: true,
            allowBackfillDays: true,
            allowSingleFormalPerDay: true,
            consentVersion: true,
            consentTitle: true,
            consentBody: true,
          },
          orderBy: { createdAt: "asc" },
        })
      ).map((project) => ({
        project,
        membershipRole: MembershipRole.OWNER,
      }))
    : (
        await prisma.projectMembership.findMany({
          where: {
            userId,
            role: { in: [MembershipRole.RESEARCH_ASSISTANT, MembershipRole.OWNER] },
          },
          select: {
            role: true,
            project: {
              select: {
                id: true,
                title: true,
                description: true,
                feedbackMode: true,
                allowBackfillDays: true,
                allowSingleFormalPerDay: true,
                consentVersion: true,
                consentTitle: true,
                consentBody: true,
              },
            },
          },
          orderBy: { createdAt: "asc" },
        })
      ).map((membership) => ({
        project: membership.project,
        membershipRole: membership.role,
      }));

  const activeEntry =
    (selectedProjectId
      ? projectList.find((entry) => entry.project.id === selectedProjectId)
      : undefined) ??
    projectList[0] ??
    null;

  const activeProject = activeEntry?.project ?? null;
  if (!activeProject) {
    return {
      projects: [],
      activeProject: null,
      canManageSettings: false,
      openAlertCount: 0,
      roster: [],
    };
  }

  const projectId = activeProject.id;
  const canManageSettings =
    isPlatformAdmin || activeEntry?.membershipRole === MembershipRole.OWNER;

  const todayYmd = getShanghaiDateString();
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [patientMemberships, consentRecords, aggregatedStats, openAlertCount] =
    await Promise.all([
      prisma.projectMembership.findMany({
        where: { projectId, role: MembershipRole.PATIENT },
        select: {
          id: true,
          userId: true,
          subjectCode: true,
          enrollmentStatus: true,
          withdrawalReason: true,
          user: {
            select: {
              isActive: true,
              lastLoginAt: true,
            },
          },
        },
        orderBy: [{ subjectCode: "asc" }, { createdAt: "asc" }],
      }),
      prisma.consentRecord.findMany({
        where: {
          projectId,
          consentVersion: activeProject.consentVersion,
          revokedAt: null,
        },
        select: { userId: true, signedAt: true },
      }),
      // Single indexed SQL aggregation: scales to 100k+ responses without transferring rows to Node.js
      prisma.$queryRaw<AggregatedPatientStatRow[]>`
        SELECT
          sr."patientId" AS "patientId",
          MAX(CASE WHEN i."code" = 'CDS_STATE_DAILY' THEN sr."entryDate" ELSE NULL END) AS "lastDailyDate",
          COUNT(*) FILTER (WHERE i."code" = 'CDS_STATE_DAILY' AND sr."entryDate" >= ${sevenDaysAgo}) AS "recent7dDailyCount",
          ARRAY_AGG(DISTINCT i."code" ORDER BY i."code") AS "completedScaleCodes"
        FROM "ScaleResponse" sr
        INNER JOIN "InstrumentVersion" iv ON iv."id" = sr."instrumentVersionId"
        INNER JOIN "Instrument" i ON i."id" = iv."instrumentId"
        WHERE sr."projectId" = ${projectId}
        GROUP BY sr."patientId"
      `,
      prisma.safetyAlert.count({
        where: {
          projectId,
          status: { in: [SafetyAlertStatus.OPEN, SafetyAlertStatus.ACKNOWLEDGED] },
        },
      }),
    ]);

  const consentByUser = new Map(consentRecords.map((c) => [c.userId, c.signedAt]));
  const statsByUser = new Map(
    aggregatedStats.map((row) => [
      row.patientId,
      {
        lastDailyDate: row.lastDailyDate ? new Date(row.lastDailyDate) : null,
        recent7dDailyCount: Number(row.recent7dDailyCount ?? 0),
        completedScaleCodes: row.completedScaleCodes ?? [],
      },
    ]),
  );

  return {
    projects: projectList.map((entry) => ({
      id: entry.project.id,
      title: entry.project.title,
      role: entry.membershipRole,
    })),
    activeProject: {
      id: activeProject.id,
      title: activeProject.title,
      description: activeProject.description,
      feedbackMode: activeProject.feedbackMode,
      allowBackfillDays: activeProject.allowBackfillDays,
      allowSingleFormalPerDay: activeProject.allowSingleFormalPerDay,
      consentVersion: activeProject.consentVersion,
      consentTitle: activeProject.consentTitle,
      consentBody: activeProject.consentBody ?? "",
    },
    canManageSettings,
    openAlertCount,
    roster: patientMemberships.map((m) => {
      const stat = statsByUser.get(m.userId);
      const lastDaily = stat?.lastDailyDate ?? null;
      const daysSinceLast = lastDaily
        ? diffCalendarDays(getShanghaiDateString(lastDaily), todayYmd)
        : null;
      const isOverdue =
        m.enrollmentStatus === "ACTIVE" && (daysSinceLast === null || daysSinceLast >= 3);

      return {
        membershipId: m.id,
        userId: m.userId,
        subjectCode: m.subjectCode ?? `SUBJ-${m.userId.slice(-6)}`,
        enrollmentStatus: m.enrollmentStatus,
        withdrawalReason: m.withdrawalReason,
        isActive: m.user.isActive,
        lastLoginAt: m.user.lastLoginAt,
        hasSignedConsent: consentByUser.has(m.userId),
        consentSignedAt: consentByUser.get(m.userId) ?? null,
        lastDailyDate: lastDaily,
        recent7dDailyCount: stat?.recent7dDailyCount ?? 0,
        isOverdue,
        completedScaleCodes: stat?.completedScaleCodes ?? [],
      };
    }),
  };
}
