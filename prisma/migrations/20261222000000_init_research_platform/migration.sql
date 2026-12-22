-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('PATIENT', 'CLINICIAN', 'RESEARCH_ASSISTANT', 'PROJECT_OWNER', 'PLATFORM_ADMIN');

-- CreateEnum
CREATE TYPE "MembershipRole" AS ENUM ('PATIENT', 'CLINICIAN', 'RESEARCH_ASSISTANT', 'OWNER');

-- CreateEnum
CREATE TYPE "EnrollmentStatus" AS ENUM ('SCREENING', 'ACTIVE', 'COMPLETED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "PatientFeedbackMode" AS ENUM ('BLIND_HIDDEN', 'COMPLETION_ONLY', 'TREND_7D', 'TREND_30D');

-- CreateEnum
CREATE TYPE "DataScope" AS ENUM ('SHARED', 'PROJECT_PRIVATE');

-- CreateEnum
CREATE TYPE "ScaleKind" AS ENUM ('BASELINE', 'DAILY', 'FOLLOW_UP');

-- CreateEnum
CREATE TYPE "InstrumentAdministration" AS ENUM ('SELF', 'CLINICIAN');

-- CreateEnum
CREATE TYPE "ResponseStatus" AS ENUM ('FORMAL', 'SUPPLEMENTARY');

-- CreateEnum
CREATE TYPE "TreatmentConfirmationStatus" AS ENUM ('PENDING', 'CONFIRMED', 'CORRECTED');

-- CreateEnum
CREATE TYPE "TreatmentModality" AS ENUM ('MEDICATION', 'PHYSICAL_THERAPY', 'PSYCHOTHERAPY', 'SELF_COPING');

-- CreateEnum
CREATE TYPE "AdverseEventSeverity" AS ENUM ('NONE', 'MILD', 'MODERATE', 'SEVERE', 'SAE');

-- CreateEnum
CREATE TYPE "SafetyAlertStatus" AS ENUM ('OPEN', 'ACKNOWLEDGED', 'RESOLVED');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT,
    "displayName" TEXT NOT NULL,
    "primaryRole" "UserRole" NOT NULL,
    "locale" TEXT NOT NULL DEFAULT 'zh-CN',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "tokenVersion" INTEGER NOT NULL DEFAULT 0,
    "failedLoginAttempts" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),
    "lastLoginAt" TIMESTAMP(3),
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Project" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "feedbackMode" "PatientFeedbackMode" NOT NULL DEFAULT 'TREND_7D',
    "allowBackfillDays" INTEGER NOT NULL DEFAULT 7,
    "allowSingleFormalPerDay" BOOLEAN NOT NULL DEFAULT true,
    "consentVersion" TEXT NOT NULL DEFAULT 'v1.0',
    "consentTitle" TEXT NOT NULL DEFAULT '临床研究知情同意书与敏感个人信息单独同意',
    "consentBody" TEXT,
    "visitSchedule" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Project_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectMembership" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "role" "MembershipRole" NOT NULL,
    "canProxyAdd" BOOLEAN NOT NULL DEFAULT false,
    "subjectCode" TEXT,
    "enrollmentStatus" "EnrollmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "enrolledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "withdrawnAt" TIMESTAMP(3),
    "withdrawalReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProjectMembership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Instrument" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "defaultScope" "DataScope" NOT NULL DEFAULT 'PROJECT_PRIVATE',
    "kind" "ScaleKind" NOT NULL,
    "administration" "InstrumentAdministration" NOT NULL DEFAULT 'SELF',
    "projectId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Instrument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InstrumentVersion" (
    "id" TEXT NOT NULL,
    "instrumentId" TEXT NOT NULL,
    "versionLabel" TEXT NOT NULL,
    "schema" JSONB NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InstrumentVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScaleResponse" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "projectId" TEXT,
    "instrumentVersionId" TEXT NOT NULL,
    "entryDate" TIMESTAMP(3) NOT NULL,
    "status" "ResponseStatus" NOT NULL DEFAULT 'FORMAL',
    "isBackfilled" BOOLEAN NOT NULL DEFAULT false,
    "reusesPreviousAnswers" BOOLEAN NOT NULL DEFAULT false,
    "totalScore" DOUBLE PRECISION,
    "subscaleScores" JSONB,
    "triggerTags" JSONB,
    "visitCode" TEXT,
    "episodeDurationMinutes" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ScaleResponse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScaleResponseRevision" (
    "id" TEXT NOT NULL,
    "responseId" TEXT NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "answers" JSONB NOT NULL,
    "totalScore" DOUBLE PRECISION,
    "subscaleScores" JSONB,
    "changeReason" TEXT,
    "editorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ScaleResponseRevision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TreatmentRecord" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "projectId" TEXT,
    "modality" "TreatmentModality" NOT NULL DEFAULT 'MEDICATION',
    "medicationName" TEXT NOT NULL,
    "singleDose" TEXT NOT NULL,
    "instructions" TEXT NOT NULL,
    "adverseEffects" JSONB NOT NULL,
    "adverseEventSeverity" "AdverseEventSeverity" NOT NULL DEFAULT 'NONE',
    "isCurrent" BOOLEAN NOT NULL DEFAULT true,
    "lastConfirmedUnchangedAt" TIMESTAMP(3),
    "notes" TEXT,
    "confirmationStatus" "TreatmentConfirmationStatus" NOT NULL DEFAULT 'PENDING',
    "confirmedById" TEXT,
    "confirmedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TreatmentRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TreatmentRevision" (
    "id" TEXT NOT NULL,
    "recordId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "payload" JSONB NOT NULL,
    "changeReason" TEXT,
    "editorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TreatmentRevision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConsentRecord" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "consentVersion" TEXT NOT NULL,
    "agreedSensitiveData" BOOLEAN NOT NULL DEFAULT true,
    "signedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),
    "ipAddress" TEXT,
    "userAgent" TEXT,

    CONSTRAINT "ConsentRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SafetyAlert" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "triggerRule" TEXT NOT NULL,
    "severity" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "status" "SafetyAlertStatus" NOT NULL DEFAULT 'OPEN',
    "resolvedById" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "resolutionNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SafetyAlert_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditEvent" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "actorRole" "UserRole",
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "before" JSONB,
    "after" JSONB,
    "reason" TEXT,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Project_slug_key" ON "Project"("slug");

-- CreateIndex
CREATE INDEX "ProjectMembership_projectId_role_idx" ON "ProjectMembership"("projectId", "role");

-- CreateIndex
CREATE INDEX "ProjectMembership_userId_role_createdAt_idx" ON "ProjectMembership"("userId", "role", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ProjectMembership_userId_projectId_role_key" ON "ProjectMembership"("userId", "projectId", "role");

-- CreateIndex
CREATE UNIQUE INDEX "ProjectMembership_projectId_subjectCode_key" ON "ProjectMembership"("projectId", "subjectCode");

-- CreateIndex
CREATE UNIQUE INDEX "Instrument_code_key" ON "Instrument"("code");

-- CreateIndex
CREATE INDEX "Instrument_administration_kind_idx" ON "Instrument"("administration", "kind");

-- CreateIndex
CREATE INDEX "Instrument_projectId_administration_code_idx" ON "Instrument"("projectId", "administration", "code");

-- CreateIndex
CREATE INDEX "InstrumentVersion_instrumentId_isActive_publishedAt_idx" ON "InstrumentVersion"("instrumentId", "isActive", "publishedAt");

-- CreateIndex
CREATE UNIQUE INDEX "InstrumentVersion_instrumentId_versionLabel_key" ON "InstrumentVersion"("instrumentId", "versionLabel");

-- CreateIndex
CREATE INDEX "ScaleResponse_patientId_entryDate_idx" ON "ScaleResponse"("patientId", "entryDate");

-- CreateIndex
CREATE INDEX "ScaleResponse_projectId_entryDate_idx" ON "ScaleResponse"("projectId", "entryDate");

-- CreateIndex
CREATE INDEX "ScaleResponse_projectId_patientId_entryDate_idx" ON "ScaleResponse"("projectId", "patientId", "entryDate");

-- CreateIndex
CREATE INDEX "ScaleResponse_instrumentVersionId_patientId_entryDate_idx" ON "ScaleResponse"("instrumentVersionId", "patientId", "entryDate");

-- CreateIndex
CREATE UNIQUE INDEX "ScaleResponseRevision_responseId_versionNumber_key" ON "ScaleResponseRevision"("responseId", "versionNumber");

-- CreateIndex
CREATE INDEX "TreatmentRecord_patientId_updatedAt_idx" ON "TreatmentRecord"("patientId", "updatedAt");

-- CreateIndex
CREATE INDEX "TreatmentRecord_projectId_confirmationStatus_updatedAt_idx" ON "TreatmentRecord"("projectId", "confirmationStatus", "updatedAt");

-- CreateIndex
CREATE INDEX "TreatmentRecord_projectId_patientId_updatedAt_idx" ON "TreatmentRecord"("projectId", "patientId", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "TreatmentRevision_recordId_version_key" ON "TreatmentRevision"("recordId", "version");

-- CreateIndex
CREATE INDEX "ConsentRecord_projectId_signedAt_idx" ON "ConsentRecord"("projectId", "signedAt");

-- CreateIndex
CREATE UNIQUE INDEX "ConsentRecord_userId_projectId_consentVersion_key" ON "ConsentRecord"("userId", "projectId", "consentVersion");

-- CreateIndex
CREATE INDEX "SafetyAlert_projectId_status_createdAt_idx" ON "SafetyAlert"("projectId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "SafetyAlert_patientId_createdAt_idx" ON "SafetyAlert"("patientId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditEvent_entityType_entityId_idx" ON "AuditEvent"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "AuditEvent_createdAt_idx" ON "AuditEvent"("createdAt");

-- AddForeignKey
ALTER TABLE "ProjectMembership" ADD CONSTRAINT "ProjectMembership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectMembership" ADD CONSTRAINT "ProjectMembership_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Instrument" ADD CONSTRAINT "Instrument_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InstrumentVersion" ADD CONSTRAINT "InstrumentVersion_instrumentId_fkey" FOREIGN KEY ("instrumentId") REFERENCES "Instrument"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScaleResponse" ADD CONSTRAINT "ScaleResponse_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScaleResponse" ADD CONSTRAINT "ScaleResponse_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScaleResponse" ADD CONSTRAINT "ScaleResponse_instrumentVersionId_fkey" FOREIGN KEY ("instrumentVersionId") REFERENCES "InstrumentVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScaleResponseRevision" ADD CONSTRAINT "ScaleResponseRevision_responseId_fkey" FOREIGN KEY ("responseId") REFERENCES "ScaleResponse"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TreatmentRecord" ADD CONSTRAINT "TreatmentRecord_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TreatmentRecord" ADD CONSTRAINT "TreatmentRecord_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TreatmentRecord" ADD CONSTRAINT "TreatmentRecord_confirmedById_fkey" FOREIGN KEY ("confirmedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TreatmentRevision" ADD CONSTRAINT "TreatmentRevision_recordId_fkey" FOREIGN KEY ("recordId") REFERENCES "TreatmentRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsentRecord" ADD CONSTRAINT "ConsentRecord_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsentRecord" ADD CONSTRAINT "ConsentRecord_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SafetyAlert" ADD CONSTRAINT "SafetyAlert_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SafetyAlert" ADD CONSTRAINT "SafetyAlert_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SafetyAlert" ADD CONSTRAINT "SafetyAlert_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
