import { hash } from "bcryptjs";
import {
  AdverseEventSeverity,
  EnrollmentStatus,
  InstrumentAdministration,
  MembershipRole,
  PatientFeedbackMode,
  PrismaClient,
  ResponseStatus,
  ScaleKind,
  TreatmentConfirmationStatus,
  TreatmentModality,
  UserRole,
} from "@prisma/client";

import {
  cds29InstrumentDefinition,
  clinicianRatedScaleDefinitions,
  dailyInstrumentDefinition,
  DEFAULT_VISIT_SCHEDULE,
  selfRatedScaleDefinitions,
} from "../src/lib/instrument-catalog";

const prisma = new PrismaClient();

function assertSafeToSeed() {
  const isProd = process.env.NODE_ENV === "production";
  if (isProd && process.env.ALLOW_DESTRUCTIVE_SEED !== "true") {
    throw new Error(
      "Refusing to run destructive seed in production. Set ALLOW_DESTRUCTIVE_SEED=true ONLY if you explicitly intend to wipe the database.",
    );
  }
}

function createDailyAnswers(score: number) {
  return Object.fromEntries(
    dailyInstrumentDefinition.sections.flatMap((section) =>
      section.items.map((item) => [item.code, score]),
    ),
  );
}

const DEFAULT_CONSENT_BODY = `一、研究目的
本研究旨在通过数字化平台追踪人格解体/现实解体障碍（DPDR）患者的症状波动、合并情绪状态与临床治疗情况，以支持规范化的临床研究与随访评估。

二、采集内容与敏感个人信息说明
本系统将收集您的量表自评/他评得分、发作诱因标签、治疗/用药记录及不良反应信息。上述内容属于《中华人民共和国个人信息保护法》规定的敏感个人信息。您点击同意即代表您对处理上述敏感个人信息给予单独同意。

三、去标识化保护措施
在科研导出与统计分析中，系统仅使用项目内受试者编码（如 DPDR-001）进行关联，不会在导出文件中包含您的真实姓名或电子邮箱。所有操作均留存审计日志。

四、自愿参与与撤回权
参与本研究完全自愿。您有权随时联系研究助理撤回知情同意并停止继续采集新数据；这不会影响您的正常医疗服务。

五、安全提示
本系统仅用于症状监测与科研管理，不替代急诊医疗服务。若您出现强烈的自伤/自杀念头或急性危险，请立即联系家人、前往就近医院急诊，或拨打全国统一心理援助热线 12356 / 北京心理危机研究与干预中心 010-82951332。`;

async function main() {
  assertSafeToSeed();

  const demoPassword = process.env.SEED_DEMO_PASSWORD || "demo12345";
  const passwordHash = await hash(demoPassword, 12);

  await prisma.safetyAlert.deleteMany();
  await prisma.consentRecord.deleteMany();
  await prisma.auditEvent.deleteMany();
  await prisma.treatmentRevision.deleteMany();
  await prisma.treatmentRecord.deleteMany();
  await prisma.scaleResponseRevision.deleteMany();
  await prisma.scaleResponse.deleteMany();
  await prisma.projectMembership.deleteMany();
  await prisma.instrumentVersion.deleteMany();
  await prisma.instrument.deleteMany();
  await prisma.project.deleteMany();
  await prisma.user.deleteMany();

  const patient = await prisma.user.create({
    data: {
      email: "patient.demo@cds.local",
      displayName: "患者演示账号",
      passwordHash,
      primaryRole: UserRole.PATIENT,
    },
  });

  const patientSecondary = await prisma.user.create({
    data: {
      email: "patient.case2@cds.local",
      displayName: "患者案例二",
      passwordHash,
      primaryRole: UserRole.PATIENT,
    },
  });

  const clinician = await prisma.user.create({
    data: {
      email: "clinician.demo@cds.local",
      displayName: "医生演示账号",
      passwordHash,
      primaryRole: UserRole.CLINICIAN,
    },
  });

  const researchAssistant = await prisma.user.create({
    data: {
      email: "research.demo@cds.local",
      displayName: "研究助理演示账号",
      passwordHash,
      primaryRole: UserRole.RESEARCH_ASSISTANT,
    },
  });

  const projectOwner = await prisma.user.create({
    data: {
      email: "pi.demo@cds.local",
      displayName: "项目负责人演示账号",
      passwordHash,
      primaryRole: UserRole.PROJECT_OWNER,
    },
  });

  const pilotProject = await prisma.project.create({
    data: {
      slug: "cds-state-daily-pilot",
      title: "CDS State Daily Pilot",
      description: "DPDR state monitoring with daily CDS-S check-ins and treatment reconciliation.",
      feedbackMode: PatientFeedbackMode.TREND_7D,
      allowBackfillDays: 7,
      allowSingleFormalPerDay: true,
      consentVersion: "v1.0",
      consentTitle: "DPDR 临床观察研究知情同意书与敏感个人信息单独同意",
      consentBody: DEFAULT_CONSENT_BODY,
      visitSchedule: DEFAULT_VISIT_SCHEDULE,
    },
  });

  const longitudinalProject = await prisma.project.create({
    data: {
      slug: "dpdr-longitudinal-study",
      title: "DPDR Longitudinal Study",
      description: "项目级纵向随访与低刺激盲态反馈演示课题。",
      feedbackMode: PatientFeedbackMode.COMPLETION_ONLY,
      allowBackfillDays: 3,
      allowSingleFormalPerDay: true,
      consentVersion: "v1.0",
      consentTitle: "DPDR 纵向随访队列知情同意书与敏感个人信息单独同意",
      consentBody: DEFAULT_CONSENT_BODY,
      visitSchedule: DEFAULT_VISIT_SCHEDULE,
    },
  });

  await prisma.projectMembership.createMany({
    data: [
      {
        userId: patient.id,
        projectId: pilotProject.id,
        role: MembershipRole.PATIENT,
        subjectCode: "DPDR-001",
        enrollmentStatus: EnrollmentStatus.ACTIVE,
      },
      {
        userId: patient.id,
        projectId: longitudinalProject.id,
        role: MembershipRole.PATIENT,
        subjectCode: "LONG-001",
        enrollmentStatus: EnrollmentStatus.ACTIVE,
      },
      {
        userId: patientSecondary.id,
        projectId: pilotProject.id,
        role: MembershipRole.PATIENT,
        subjectCode: "DPDR-002",
        enrollmentStatus: EnrollmentStatus.SCREENING,
      },
      {
        userId: clinician.id,
        projectId: pilotProject.id,
        role: MembershipRole.CLINICIAN,
      },
      {
        userId: clinician.id,
        projectId: longitudinalProject.id,
        role: MembershipRole.CLINICIAN,
      },
      {
        userId: researchAssistant.id,
        projectId: pilotProject.id,
        role: MembershipRole.RESEARCH_ASSISTANT,
        canProxyAdd: true,
      },
      {
        userId: researchAssistant.id,
        projectId: longitudinalProject.id,
        role: MembershipRole.RESEARCH_ASSISTANT,
        canProxyAdd: true,
      },
      {
        userId: projectOwner.id,
        projectId: pilotProject.id,
        role: MembershipRole.OWNER,
        canProxyAdd: true,
      },
      {
        userId: projectOwner.id,
        projectId: longitudinalProject.id,
        role: MembershipRole.OWNER,
        canProxyAdd: true,
      },
    ],
  });

  // patient.demo has signed consent; patient.case2 is intentionally left unsigned to demo eConsent gate
  await prisma.consentRecord.create({
    data: {
      userId: patient.id,
      projectId: pilotProject.id,
      consentVersion: "v1.0",
      agreedSensitiveData: true,
    },
  });

  // Daily CDS-S (v2-zh-state-intl with fixed item 14)
  const dailyInstrument = await prisma.instrument.create({
    data: {
      code: dailyInstrumentDefinition.code,
      title: dailyInstrumentDefinition.title,
      description: dailyInstrumentDefinition.summary,
      kind: ScaleKind.DAILY,
      administration: InstrumentAdministration.SELF,
      projectId: pilotProject.id,
    },
  });

  const dailyVersion = await prisma.instrumentVersion.create({
    data: {
      instrumentId: dailyInstrument.id,
      versionLabel: dailyInstrumentDefinition.versionLabel,
      schema: dailyInstrumentDefinition,
      isActive: true,
      publishedAt: new Date(),
    },
  });

  // Full structured self-rated & clinician-rated scales
  for (const def of [...selfRatedScaleDefinitions, ...clinicianRatedScaleDefinitions]) {
    const instrument = await prisma.instrument.create({
      data: {
        code: def.code,
        title: def.title,
        description: def.summary,
        kind: def.code === cds29InstrumentDefinition.code ? ScaleKind.BASELINE : ScaleKind.FOLLOW_UP,
        administration:
          def.administration === "SELF"
            ? InstrumentAdministration.SELF
            : InstrumentAdministration.CLINICIAN,
        projectId: pilotProject.id,
      },
    });

    await prisma.instrumentVersion.create({
      data: {
        instrumentId: instrument.id,
        versionLabel: def.versionLabel,
        schema: def,
        isActive: true,
        publishedAt: new Date(),
      },
    });
  }

  const dailyScores = [41, 39, 38, 35, 33, 31, 29];
  const now = new Date();

  for (const [index, score] of dailyScores.entries()) {
    const entryDate = new Date(now);
    entryDate.setDate(now.getDate() - (dailyScores.length - index - 1));
    entryDate.setHours(20, 30, 0, 0);

    const status = index === 3 ? ResponseStatus.SUPPLEMENTARY : ResponseStatus.FORMAL;
    const reusesPreviousAnswers = index !== 0;
    const isBackfilled = index === 3;
    const response = await prisma.scaleResponse.create({
      data: {
        patientId: patient.id,
        projectId: pilotProject.id,
        instrumentVersionId: dailyVersion.id,
        entryDate,
        status,
        isBackfilled,
        reusesPreviousAnswers,
        totalScore: score,
        triggerTags: status === ResponseStatus.SUPPLEMENTARY ? ["睡眠不足", "工作学习压力"] : undefined,
        episodeDurationMinutes: status === ResponseStatus.SUPPLEMENTARY ? 45 : null,
      },
    });

    await prisma.scaleResponseRevision.create({
      data: {
        responseId: response.id,
        versionNumber: 1,
        totalScore: score,
        editorId: patient.id,
        answers: createDailyAnswers(score),
      },
    });
  }

  const pendingTreatment = await prisma.treatmentRecord.create({
    data: {
      patientId: patient.id,
      projectId: pilotProject.id,
      modality: TreatmentModality.MEDICATION,
      medicationName: "盐酸舍曲林",
      singleDose: "50 mg",
      instructions: "qd after breakfast",
      adverseEffects: ["恶心 / 胃部不适", "口干"],
      adverseEventSeverity: AdverseEventSeverity.MILD,
      notes: "最近一周睡眠略差，但仍按时服药。",
      confirmationStatus: TreatmentConfirmationStatus.PENDING,
    },
  });

  await prisma.treatmentRevision.create({
    data: {
      recordId: pendingTreatment.id,
      version: 1,
      editorId: patient.id,
      payload: {
        modality: TreatmentModality.MEDICATION,
        medicationName: "盐酸舍曲林",
        singleDose: "50 mg",
        instructions: "qd after breakfast",
        adverseEffects: ["恶心 / 胃部不适", "口干"],
        adverseEventSeverity: AdverseEventSeverity.MILD,
        notes: "最近一周睡眠略差，但仍按时服药。",
      },
    },
  });

  const confirmedTreatment = await prisma.treatmentRecord.create({
    data: {
      patientId: patient.id,
      projectId: pilotProject.id,
      modality: TreatmentModality.MEDICATION,
      medicationName: "阿立哌唑",
      singleDose: "5 mg",
      instructions: "qn",
      adverseEffects: ["困倦 / 嗜睡"],
      adverseEventSeverity: AdverseEventSeverity.MILD,
      notes: "医生已核对门诊处方。",
      confirmationStatus: TreatmentConfirmationStatus.CONFIRMED,
      confirmedById: clinician.id,
      confirmedAt: new Date(now.getTime() - 1000 * 60 * 60 * 24),
    },
  });

  await prisma.treatmentRevision.createMany({
    data: [
      {
        recordId: confirmedTreatment.id,
        version: 1,
        editorId: patient.id,
        payload: {
          modality: TreatmentModality.MEDICATION,
          medicationName: "阿立哌唑",
          singleDose: "5 mg",
          instructions: "qn",
          adverseEffects: ["困倦 / 嗜睡"],
          adverseEventSeverity: AdverseEventSeverity.MILD,
          notes: "患者录入。",
        },
      },
      {
        recordId: confirmedTreatment.id,
        version: 2,
        editorId: clinician.id,
        changeReason: "核对门诊处方一致",
        payload: {
          modality: TreatmentModality.MEDICATION,
          medicationName: "阿立哌唑",
          singleDose: "5 mg",
          instructions: "qn",
          adverseEffects: ["困倦 / 嗜睡"],
          adverseEventSeverity: AdverseEventSeverity.MILD,
          notes: "医生确认沿用当前方案。",
          confirmationStatus: TreatmentConfirmationStatus.CONFIRMED,
        },
      },
    ],
  });

  const secondaryPendingTreatment = await prisma.treatmentRecord.create({
    data: {
      patientId: patientSecondary.id,
      projectId: pilotProject.id,
      modality: TreatmentModality.MEDICATION,
      medicationName: "帕罗西汀",
      singleDose: "20 mg",
      instructions: "qd after breakfast",
      adverseEffects: ["口干"],
      adverseEventSeverity: AdverseEventSeverity.MILD,
      notes: "新近开始服用，需要医生确认是否与处方一致。",
      confirmationStatus: TreatmentConfirmationStatus.PENDING,
    },
  });

  await prisma.treatmentRevision.create({
    data: {
      recordId: secondaryPendingTreatment.id,
      version: 1,
      editorId: patientSecondary.id,
      payload: {
        modality: TreatmentModality.MEDICATION,
        medicationName: "帕罗西汀",
        singleDose: "20 mg",
        instructions: "qd after breakfast",
        adverseEffects: ["口干"],
        adverseEventSeverity: AdverseEventSeverity.MILD,
      },
    },
  });

  await prisma.auditEvent.createMany({
    data: [
      {
        actorId: patient.id,
        actorRole: UserRole.PATIENT,
        action: "consent.signed",
        entityType: "Project",
        entityId: pilotProject.id,
        after: { consentVersion: "v1.0", agreedSensitiveData: true },
      },
      {
        actorId: patient.id,
        actorRole: UserRole.PATIENT,
        action: "scale_response.seeded",
        entityType: "InstrumentVersion",
        entityId: dailyVersion.id,
        after: { responseCount: dailyScores.length },
      },
      {
        actorId: clinician.id,
        actorRole: UserRole.CLINICIAN,
        action: "treatment_record.reviewed",
        entityType: "TreatmentRecord",
        entityId: confirmedTreatment.id,
        reason: "核对门诊处方一致",
        after: {
          medicationName: confirmedTreatment.medicationName,
          confirmationStatus: confirmedTreatment.confirmationStatus,
        },
      },
    ],
  });

  console.log("Seeded demo accounts, projects, full structured instrument versions, responses, and treatments.");
  console.log(`Accounts created: ${patient.email}, ${patientSecondary.email}, ${clinician.email}, ${researchAssistant.email}, ${projectOwner.email}`);
  console.log("Passwords were set from SEED_DEMO_PASSWORD (not printed for security).");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
