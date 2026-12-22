import {
  AdverseEventSeverity,
  EnrollmentStatus,
  PatientFeedbackMode,
  ResponseStatus,
  SafetyAlertStatus,
  TreatmentModality,
} from "@prisma/client";
import { z } from "zod";

import { diffCalendarDays, getShanghaiDateString, parseShanghaiDate } from "@/lib/date-utils";

export function parseListField(raw: string): string[] {
  return raw
    .split(/[\n,，、；;]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export const ymdDateSchema = z
  .string()
  .trim()
  .refine((val) => parseShanghaiDate(val) !== null, "日期格式无效，须为有效的 YYYY-MM-DD");

export function validateEntryDateWithinWindow(ymd: string, allowBackfillDays: number) {
  const parsed = parseShanghaiDate(ymd);
  if (!parsed) {
    return { ok: false as const, error: "invalid-date" };
  }

  const todayYmd = getShanghaiDateString();
  const daysAgo = diffCalendarDays(ymd, todayYmd);

  if (Number.isNaN(daysAgo) || daysAgo < 0) {
    return { ok: false as const, error: "future-date" };
  }

  if (daysAgo > allowBackfillDays) {
    return { ok: false as const, error: "backfill-window-exceeded" };
  }

  return {
    ok: true as const,
    date: parsed,
    isBackfilled: daysAgo > 0,
    todayYmd,
  };
}

export const dailyResponseMetaSchema = z.object({
  projectId: z.string().trim().min(1).max(64),
  instrumentVersionId: z.string().trim().min(1).max(64),
  entryDate: ymdDateSchema,
  status: z.nativeEnum(ResponseStatus).default(ResponseStatus.FORMAL),
  reusesPreviousAnswers: z.boolean().default(false),
  confirmMedicationsUnchanged: z.boolean().default(false),
  triggerTags: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
  episodeDurationMinutes: z
    .number()
    .int()
    .min(0)
    .max(1440)
    .nullable()
    .optional(),
});

export const structuredScaleMetaSchema = z.object({
  projectId: z.string().trim().min(1).max(64),
  instrumentCode: z.string().trim().min(1).max(40),
  instrumentVersionId: z.string().trim().min(1).max(64),
  entryDate: ymdDateSchema,
  visitCode: z.string().trim().max(40).optional(),
  patientId: z.string().trim().max(64).optional(),
});

export const treatmentSubmitSchema = z.object({
  projectId: z.string().trim().min(1).max(64),
  modality: z.nativeEnum(TreatmentModality).default(TreatmentModality.MEDICATION),
  medicationName: z.string().trim().min(1, "名称不能为空").max(100, "名称最多 100 字"),
  singleDose: z.string().trim().min(1, "剂量/强度不能为空").max(60, "剂量/强度最多 60 字"),
  instructions: z.string().trim().min(1, "用法/频次不能为空").max(200, "用法/频次最多 200 字"),
  adverseEffects: z.array(z.string().trim().min(1).max(50)).max(20).default([]),
  adverseEventSeverity: z.nativeEnum(AdverseEventSeverity).default(AdverseEventSeverity.NONE),
  notes: z.string().trim().max(1000, "备注最多 1000 字").optional(),
});

export const treatmentReviewSchema = z.object({
  recordId: z.string().trim().min(1).max(64),
  decision: z.enum(["CONFIRMED", "CORRECTED"]),
  expectedVersion: z.number().int().min(1),
  modality: z.nativeEnum(TreatmentModality).default(TreatmentModality.MEDICATION),
  medicationName: z.string().trim().min(1).max(100),
  singleDose: z.string().trim().min(1).max(60),
  instructions: z.string().trim().min(1).max(200),
  adverseEffects: z.array(z.string().trim().min(1).max(50)).max(20).default([]),
  adverseEventSeverity: z.nativeEnum(AdverseEventSeverity).default(AdverseEventSeverity.NONE),
  notes: z.string().trim().max(1000).optional(),
  changeReason: z.string().trim().max(500).optional(),
});

export const signConsentSchema = z.object({
  projectId: z.string().trim().min(1).max(64),
  consentVersion: z.string().trim().min(1).max(32),
  agreedStudy: z.literal(true),
  agreedSensitiveData: z.literal(true),
});

export const resolveSafetyAlertSchema = z.object({
  alertId: z.string().trim().min(1).max(64),
  status: z.enum([SafetyAlertStatus.ACKNOWLEDGED, SafetyAlertStatus.RESOLVED]),
  resolutionNote: z.string().trim().min(1).max(1000),
});

export const enrollPatientSchema = z.object({
  projectId: z.string().trim().min(1).max(64),
  email: z.string().trim().toLowerCase().email("邮箱格式不正确").max(254),
  displayName: z.string().trim().min(1, "姓名/昵称不能为空").max(60),
  subjectCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{3,24}$/, "受试者编码需为 3–24 位大写字母/数字/短横线"),
  initialPassword: z.string().min(8, "初始密码至少 8 位").max(128).optional().or(z.literal("")),
});

export const updateEnrollmentSchema = z.object({
  projectId: z.string().trim().min(1).max(64),
  membershipId: z.string().trim().min(1).max(64),
  enrollmentStatus: z.nativeEnum(EnrollmentStatus),
  withdrawalReason: z.string().trim().max(500).optional(),
  isActive: z.boolean(),
});

export const resetPatientPasswordSchema = z.object({
  projectId: z.string().trim().min(1).max(64),
  userId: z.string().trim().min(1).max(64),
  newPassword: z.string().min(8, "新密码至少 8 位").max(128),
});

export const updateProjectSettingsSchema = z.object({
  projectId: z.string().trim().min(1).max(64),
  feedbackMode: z.nativeEnum(PatientFeedbackMode),
  allowBackfillDays: z.number().int().min(0).max(90),
  allowSingleFormalPerDay: z.boolean(),
  consentVersion: z.string().trim().min(1).max(32),
  consentTitle: z.string().trim().min(2).max(120),
  consentBody: z.string().trim().min(10).max(10000),
});
