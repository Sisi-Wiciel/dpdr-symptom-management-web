import { MembershipRole, UserRole } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";

import { getRequestAuditMeta } from "@/lib/auth/rate-limit";
import { getViewerSession } from "@/lib/auth/server";
import { isResearchRole } from "@/lib/auth/session";
import { buildCsvDocument } from "@/lib/csv-export";
import { structuredInstrumentMap } from "@/lib/instrument-catalog";
import { prisma } from "@/lib/prisma";

export async function GET(request: NextRequest) {
  const session = await getViewerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isResearchRole(session.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = request.nextUrl;
  const projectId = searchParams.get("projectId")?.trim() ?? "";
  const dataset = searchParams.get("dataset")?.trim() ?? "responses";

  if (!projectId) {
    return NextResponse.json({ error: "Missing projectId" }, { status: 400 });
  }

  if (!["responses", "treatments", "dictionary"].includes(dataset)) {
    return NextResponse.json({ error: "Invalid dataset" }, { status: 400 });
  }

  if (session.role !== UserRole.PLATFORM_ADMIN) {
    const membership = await prisma.projectMembership.findFirst({
      where: {
        userId: session.sub,
        projectId,
        role: { in: [MembershipRole.RESEARCH_ASSISTANT, MembershipRole.OWNER] },
      },
      select: { id: true },
    });
    if (!membership) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, slug: true },
  });

  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const subjectMemberships = await prisma.projectMembership.findMany({
    where: { projectId, role: MembershipRole.PATIENT },
    select: { userId: true, subjectCode: true, enrollmentStatus: true },
  });
  const subjectCodeMap = new Map(
    subjectMemberships.map((m) => [m.userId, m.subjectCode ?? `SUBJ-${m.userId.slice(-6)}`]),
  );

  let csv = "";
  let rowCount = 0;

  if (dataset === "dictionary") {
    const headers = ["instrument_code", "version_label", "administration", "scoring", "item_code", "response_mode", "reverse_scored", "prompt"];
    const rows: Array<Array<unknown>> = [];
    for (const def of Object.values(structuredInstrumentMap)) {
      for (const section of def.sections) {
        for (const item of section.items) {
          rows.push([
            def.code,
            def.versionLabel,
            def.administration,
            def.scoring,
            item.code,
            item.responseMode,
            item.responseMode === "choice" && item.reverse ? "YES" : "NO",
            item.prompt,
          ]);
        }
      }
    }
    rowCount = rows.length;
    csv = buildCsvDocument(headers, rows);
  } else if (dataset === "treatments") {
    const records = await prisma.treatmentRecord.findMany({
      where: { projectId },
      select: {
        id: true,
        patientId: true,
        modality: true,
        medicationName: true,
        singleDose: true,
        instructions: true,
        adverseEffects: true,
        adverseEventSeverity: true,
        confirmationStatus: true,
        confirmedAt: true,
        lastConfirmedUnchangedAt: true,
        notes: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { createdAt: "asc" },
    });
    const headers = [
      "record_id",
      "subject_code",
      "modality",
      "medication_name",
      "single_dose",
      "instructions",
      "adverse_effects",
      "adverse_event_severity",
      "confirmation_status",
      "confirmed_at",
      "last_confirmed_unchanged_at",
      "notes",
      "created_at",
      "updated_at",
    ];
    const rows = records.map((r) => [
      r.id,
      subjectCodeMap.get(r.patientId) ?? `SUBJ-${r.patientId.slice(-6)}`,
      r.modality,
      r.medicationName,
      r.singleDose,
      r.instructions,
      r.adverseEffects,
      r.adverseEventSeverity,
      r.confirmationStatus,
      r.confirmedAt,
      r.lastConfirmedUnchangedAt,
      r.notes,
      r.createdAt,
      r.updatedAt,
    ]);
    rowCount = rows.length;
    csv = buildCsvDocument(headers, rows);
  } else {
    const responses = await prisma.scaleResponse.findMany({
      where: { projectId },
      select: {
        id: true,
        patientId: true,
        visitCode: true,
        entryDate: true,
        status: true,
        isBackfilled: true,
        reusesPreviousAnswers: true,
        episodeDurationMinutes: true,
        triggerTags: true,
        totalScore: true,
        subscaleScores: true,
        createdAt: true,
        instrumentVersion: {
          select: {
            versionLabel: true,
            instrument: { select: { code: true } },
          },
        },
        revisions: {
          orderBy: { versionNumber: "desc" },
          take: 1,
          select: { versionNumber: true, answers: true },
        },
      },
      orderBy: [{ entryDate: "asc" }, { createdAt: "asc" }],
    });
    const headers = [
      "response_id",
      "subject_code",
      "instrument_code",
      "version_label",
      "visit_code",
      "entry_date",
      "status",
      "is_backfilled",
      "reuses_previous_answers",
      "episode_duration_minutes",
      "trigger_tags",
      "total_score",
      "subscale_scores_json",
      "revision_number",
      "answers_json",
      "created_at",
    ];
    const rows = responses.map((r) => [
      r.id,
      subjectCodeMap.get(r.patientId) ?? `SUBJ-${r.patientId.slice(-6)}`,
      r.instrumentVersion.instrument.code,
      r.instrumentVersion.versionLabel,
      r.visitCode,
      r.entryDate,
      r.status,
      r.isBackfilled,
      r.reusesPreviousAnswers,
      r.episodeDurationMinutes,
      r.triggerTags,
      r.totalScore,
      r.subscaleScores,
      r.revisions[0]?.versionNumber ?? 1,
      r.revisions[0]?.answers ?? {},
      r.createdAt,
    ]);
    rowCount = rows.length;
    csv = buildCsvDocument(headers, rows);
  }

  const meta = await getRequestAuditMeta();
  await prisma.auditEvent.create({
    data: {
      actorId: session.sub,
      actorRole: session.role,
      action: "research.data_exported",
      entityType: "Project",
      entityId: projectId,
      after: { dataset, rowCount, anonymized: true },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    },
  });

  const safeFilename = `${project.slug}-${dataset}-${new Date().toISOString().slice(0, 10)}.csv`;

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${safeFilename}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
