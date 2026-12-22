import {
  PatientFeedbackMode,
  TreatmentConfirmationStatus,
  TreatmentModality,
  UserRole,
} from "@prisma/client";

import { EConsentGate } from "@/components/econsent-gate";
import { PatientDailyInstrumentForm } from "@/components/patient-daily-instrument-form";
import { PatientScaleForm } from "@/components/patient-scale-form";
import { PatientTreatmentForm } from "@/components/patient-treatment-form";
import { Sparkline } from "@/components/sparkline";
import { StatusBanner } from "@/components/status-banner";
import { WorkspaceShell } from "@/components/workspace-shell";
import { requireViewerSession } from "@/lib/auth/server";
import { getRoleLabel } from "@/lib/auth/session";
import { getPatientWorkspaceData } from "@/lib/dashboard-data";
import { getShanghaiDateString, parseShanghaiDate } from "@/lib/date-utils";
import {
  dailyInstrumentDefinition,
  getInstrumentDefinitionByCode,
} from "@/lib/instrument-catalog";
import { getNavItemsForRole } from "@/lib/workspace-nav";

function formatShortDate(value: Date) {
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    month: "2-digit",
    day: "2-digit",
  }).format(value);
}

function formatRecordDate(value: Date) {
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(value);
}

function getTreatmentStatusText(status: TreatmentConfirmationStatus) {
  switch (status) {
    case TreatmentConfirmationStatus.CONFIRMED:
      return "医生已确认";
    case TreatmentConfirmationStatus.CORRECTED:
      return "医生已更正";
    default:
      return "待医生审核";
  }
}

function getModalityLabel(modality: TreatmentModality) {
  switch (modality) {
    case TreatmentModality.PHYSICAL_THERAPY:
      return "物理治疗";
    case TreatmentModality.PSYCHOTHERAPY:
      return "心理治疗";
    case TreatmentModality.SELF_COPING:
      return "自我应对";
    default:
      return "药物治疗";
  }
}

function resolveBanner(submitted?: string, error?: string, scale?: string) {
  if (submitted === "consent-signed") {
    return { tone: "success" as const, title: "电子知情同意已签署", message: "您现在可以开始每日打卡与阶段量表评估。" };
  }
  if (submitted === "daily-response") {
    return { tone: "success" as const, title: "今日 CDS-S 已保存", message: "记录已写入版本化历史与审计日志。" };
  }
  if (submitted === "daily-downgraded") {
    return { tone: "success" as const, title: "记录已保存为补充记录", message: "该日期已存在正式记录，按课题规则已自动归为补充记录。" };
  }
  if (submitted === "scale") {
    return { tone: "success" as const, title: `${scale ?? "量表"} 提交成功`, message: "总分与因子分已自动计算并归档。" };
  }
  if (submitted === "treatment-record") {
    return { tone: "success" as const, title: "治疗记录已提交", message: "已进入医生审核队列，确认后将在此同步状态。" };
  }
  if (submitted === "treatment-sae") {
    return { tone: "crisis" as const, title: "已上报严重不良事件 (SAE)", message: "系统已置顶提醒课题医生，如症状急重请立即线下就医。" };
  }

  const errorMap: Record<string, string> = {
    "consent-required": "请先阅读并签署当前课题的电子知情同意书与敏感信息单独同意。",
    forbidden: "无权访问该课题或操作无效，请刷新页面后重试。",
    "future-date": "记录日期不能晚于今日（北京时间）。",
    "backfill-window-exceeded": "所选日期超出本课题允许的补录时间窗。",
    "invalid-date": "日期格式无效，请重新选择。",
    "invalid-score": "部分题目未作答或数值超出量表范围，请检查后重新提交。",
    "invalid-input": "提交内容格式不正确或超出长度限制。",
    "instrument-missing": "当前课题尚未激活该量表版本。",
    "instrument-stale": "量表版本已更新，请刷新页面后重新填写。",
    "treatment-invalid": "请完整填写药物/干预名称、剂量与用法，并注意字数上限。",
  };

  if (error && errorMap[error]) {
    return { tone: "error" as const, title: "提交未完成", message: errorMap[error] };
  }
  return null;
}

type PatientPageProps = {
  searchParams?: Promise<{
    project?: string;
    submitted?: string;
    error?: string;
    scale?: string;
    crisis?: string;
  }>;
};

export default async function PatientPage({ searchParams }: PatientPageProps) {
  const session = await requireViewerSession([UserRole.PATIENT], "/patient");
  const resolved = searchParams ? await searchParams : {};
  const data = await getPatientWorkspaceData(session.sub, resolved.project);

  const todayYmd = getShanghaiDateString();
  const backfillDays = data.activeProject?.allowBackfillDays ?? 7;
  const todayDate = parseShanghaiDate(todayYmd) ?? new Date();
  const minDate = new Date(todayDate.getTime() - backfillDays * 24 * 60 * 60 * 1000);
  const minEntryDate = getShanghaiDateString(minDate);

  const feedbackMode = data.activeProject?.feedbackMode ?? PatientFeedbackMode.TREND_7D;
  const hideScores =
    feedbackMode === PatientFeedbackMode.BLIND_HIDDEN ||
    feedbackMode === PatientFeedbackMode.COMPLETION_ONLY;
  const banner = resolveBanner(resolved.submitted, resolved.error, resolved.scale);

  return (
    <WorkspaceShell
      badge="Patient workspace"
      title="患者端"
      description="支持电子知情同意、每日 CDS-S（防误触/诱因记录）、国际标准阶段量表与治疗记录审核。"
      activeHref="/patient"
      navItems={getNavItemsForRole(session.role)}
      projects={data.projects}
      activeProjectId={data.activeProject?.id ?? null}
      viewer={{
        displayName: session.displayName,
        email: session.email,
        roleLabel: getRoleLabel(session.role),
      }}
    >
      {resolved.crisis === "1" ? (
        <StatusBanner
          tone="crisis"
          title="关怀提示与 24 小时危机援助资源"
          message="系统关注到您刚提交的内容可能包含较高的情绪痛苦或安全风险，已第一时间提醒课题医生。若您此刻感到难以承受或存在自伤念头，请立即联系信任的家人朋友、前往最近医院急诊，或拨打全国心理援助热线 12356 / 北京心理危机研究与干预中心 010-82951332（24小时）。"
        />
      ) : null}

      {banner ? <StatusBanner tone={banner.tone} title={banner.title} message={banner.message} /> : null}

      {!data.activeProject ? (
        <section className="surface-card rounded-[32px] p-8">
          <h2 className="text-2xl font-semibold text-[var(--ink)]">尚未分配研究课题</h2>
          <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
            请联系研究助理将您的账号加入对应课题并生成受试者编码。
          </p>
        </section>
      ) : !data.hasSignedConsent ? (
        <EConsentGate
          projectId={data.activeProject.id}
          projectTitle={data.activeProject.title}
          consentVersion={data.activeProject.consentVersion}
          consentTitle={data.activeProject.consentTitle}
          consentBody={data.activeProject.consentBody ?? ""}
        />
      ) : (
        <>
          <section className="surface-card rounded-[32px] p-6 md:p-10">
            <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
              <div className="space-y-3">
                <span className="eyebrow">
                  {data.subjectCode ? `受试者 ${data.subjectCode}` : "已入组"} · {data.activeProject.title}
                </span>
                <h2 className="display-heading text-3xl font-semibold text-[var(--ink)] md:text-5xl">
                  {data.submittedToday
                    ? "今日 CDS-S 已完成打卡"
                    : data.latestResponse
                      ? `最近一次记录于 ${formatShortDate(data.latestResponse.entryDate)}`
                      : "欢迎开始首次记录"}
                </h2>
                <p className="max-w-2xl text-sm leading-7 text-[var(--muted)] md:text-base">
                  {feedbackMode === PatientFeedbackMode.BLIND_HIDDEN
                    ? "当前课题为低刺激盲态反馈模式，系统仅安全记录您的作答，不展示实时分值与波动曲线。"
                    : feedbackMode === PatientFeedbackMode.COMPLETION_ONLY
                      ? "当前课题仅反馈打卡完成状态，避免过度关注分值波动引发焦虑。"
                      : "完成全部题目后将自动同步趋势图；如有需要也可记录发作诱因与用药变化。"}
                </p>
              </div>

              {!hideScores ? (
                <div className="rounded-[28px] border border-[var(--line)] bg-white/70 px-6 py-5 text-right">
                  <p className="text-xs uppercase tracking-[0.18em] text-[var(--muted)]">latest average score</p>
                  <p className="display-heading mt-2 text-5xl font-semibold text-[var(--ink)]">
                    {data.latestResponse?.totalScore?.toFixed(1) ?? "--"}
                  </p>
                  <p className="mt-2 text-xs text-[var(--muted)]">
                    {data.latestResponse?.meta ?? "等待首次提交"}
                  </p>
                </div>
              ) : (
                <div className="rounded-[28px] border border-[var(--line)] bg-white/70 px-6 py-5 text-right">
                  <p className="text-xs uppercase tracking-[0.18em] text-[var(--muted)]">today status</p>
                  <p className="display-heading mt-2 text-3xl font-semibold text-[var(--accent-ink)]">
                    {data.submittedToday ? "已完成" : "待打卡"}
                  </p>
                  <p className="mt-2 text-xs text-[var(--muted)]">已完成累计 {data.history.length} 条近期记录</p>
                </div>
              )}
            </div>
          </section>

          {data.dailyInstrumentVersionId ? (
            <PatientDailyInstrumentForm
              projectId={data.activeProject.id}
              instrument={dailyInstrumentDefinition}
              instrumentVersionId={data.dailyInstrumentVersionId}
              previousAnswers={data.previousAnswers}
              entryDateDefault={todayYmd}
              minEntryDate={minEntryDate}
              hideScorePreview={hideScores}
              allowSingleFormalPerDay={data.activeProject.allowSingleFormalPerDay}
            />
          ) : (
            <section className="surface-card rounded-[32px] p-8">
              <h3 className="text-2xl font-semibold text-[var(--ink)]">每日量表尚未激活</h3>
              <p className="mt-3 text-sm text-[var(--muted)]">请等待研究端为当前课题激活 daily CDS-S 版本。</p>
            </section>
          )}

          <section className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
            {!hideScores ? (
              <article className="surface-card rounded-[32px] p-6 md:p-8">
                <div className="flex items-end justify-between gap-4">
                  <div>
                    <h3 className="text-2xl font-semibold text-[var(--ink)]">
                      {feedbackMode === PatientFeedbackMode.TREND_30D ? "最近 30 条趋势" : "最近 7 条趋势"}
                    </h3>
                    <p className="mt-2 text-sm text-[var(--muted)]">
                      按 0–100 平均分展示近期波动轨迹。
                    </p>
                  </div>
                  <p className="text-xs font-semibold text-[var(--accent-warm)]">
                    {data.trendValues.length} 条记录
                  </p>
                </div>
                <div className="mt-6 rounded-[24px] border border-[var(--line)] bg-white/70 p-5">
                  {data.trendValues.length > 0 ? (
                    <Sparkline values={data.trendValues} />
                  ) : (
                    <p className="text-sm text-[var(--muted)]">还没有可展示的趋势数据。</p>
                  )}
                </div>
              </article>
            ) : (
              <article className="surface-card rounded-[32px] p-6 md:p-8">
                <h3 className="text-2xl font-semibold text-[var(--ink)]">低刺激打卡提醒</h3>
                <p className="mt-3 text-sm leading-7 text-[var(--muted)]">
                  为了减少“过度自我监测”带来的焦虑循环，当前课题已隐藏分值曲线。您只需要在每天方便时如实记录一次即可，医生和研究团队会在后台为您跟踪变化。
                </p>
              </article>
            )}

            <article className="surface-card rounded-[32px] p-6 md:p-8">
              <h3 className="text-2xl font-semibold text-[var(--ink)]">治疗与干预记录</h3>
              <p className="mt-2 text-sm text-[var(--muted)]">
                支持药物、物理与心理治疗；提交后进入医生核对流程，严重不良事件 (SAE) 将自动触发高优先级提醒。
              </p>
              <PatientTreatmentForm projectId={data.activeProject.id} />
            </article>
          </section>

          <section className="surface-card rounded-[32px] p-6 md:p-8">
            <h3 className="text-2xl font-semibold text-[var(--ink)]">阶段性自评量表（CDS-29 / DES-II / SDS）</h3>
            <p className="mt-2 text-sm text-[var(--muted)]">
              已按国际标准实现题项录入、反向计分（SDS 第 2/5/6/11/12/14/16/17/18/20 题）与因子分自动计算。
            </p>
            <div className="mt-6 space-y-4">
              {data.availableSelfScales.length > 0 ? (
                data.availableSelfScales.map((scale) => {
                  const def = getInstrumentDefinitionByCode(scale.code);
                  if (!def) return null;
                  const lastLabel = scale.lastSubmission
                    ? hideScores
                      ? `上次已完成：${formatRecordDate(scale.lastSubmission.entryDate)}`
                      : `上次完成：${formatRecordDate(scale.lastSubmission.entryDate)} · 总分 ${scale.lastSubmission.totalScore?.toFixed(1) ?? "--"}`
                    : "尚未提交过";
                  return (
                    <PatientScaleForm
                      key={scale.code}
                      projectId={data.activeProject!.id}
                      instrument={def}
                      instrumentVersionId={scale.versionId}
                      entryDateDefault={todayYmd}
                      lastSubmissionLabel={lastLabel}
                    />
                  );
                })
              ) : (
                <p className="text-sm text-[var(--muted)]">当前课题暂未启用阶段自评量表。</p>
              )}
            </div>
          </section>

          <section className="grid gap-6 xl:grid-cols-2">
            <article className="surface-card rounded-[32px] p-6 md:p-8">
              <h3 className="text-2xl font-semibold text-[var(--ink)]">近期打卡记录</h3>
              <div className="mt-5 space-y-3">
                {data.history.length > 0 ? (
                  data.history.map((entry) => (
                    <div
                      key={entry.id}
                      className="grid gap-2 rounded-[20px] border border-[var(--line)] bg-white/70 px-4 py-4 md:grid-cols-[120px_80px_minmax(0,1fr)] md:items-center"
                    >
                      <p className="text-sm font-semibold text-[var(--ink)]">{formatRecordDate(entry.entryDate)}</p>
                      <p className="display-heading text-2xl font-semibold text-[var(--accent-ink)]">
                        {hideScores ? "已记" : (entry.totalScore?.toFixed(1) ?? "--")}
                      </p>
                      <p className="text-xs leading-5 text-[var(--muted)]">
                        {entry.meta}
                        {entry.episodeDurationMinutes ? ` · 持续约 ${entry.episodeDurationMinutes} 分钟` : ""}
                      </p>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-[var(--muted)]">还没有历史记录。</p>
                )}
              </div>
            </article>

            <article className="surface-card rounded-[32px] p-6 md:p-8">
              <h3 className="text-2xl font-semibold text-[var(--ink)]">治疗记录历史</h3>
              <div className="mt-5 space-y-3">
                {data.treatments.length > 0 ? (
                  data.treatments.map((record) => (
                    <div key={record.id} className="rounded-[20px] border border-[var(--line)] bg-white/70 px-4 py-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-[var(--ink)]">
                            [{getModalityLabel(record.modality)}] {record.medicationName}
                          </p>
                          <p className="mt-1 text-xs text-[var(--muted)]">
                            {record.singleDose} · {record.instructions}
                          </p>
                        </div>
                        <span className="rounded-full bg-[var(--accent-soft)] px-3 py-1 text-xs font-semibold text-[var(--accent-ink)]">
                          {getTreatmentStatusText(record.confirmationStatus)}
                        </span>
                      </div>
                      <p className="mt-2 text-xs text-[var(--muted)]">
                        不良反应：{record.adverseEffectsText}（严重度：{record.adverseEventSeverity}）
                      </p>
                      <p className="mt-1 text-xs text-[var(--muted)]">
                        更新：{formatRecordDate(record.updatedAt)}
                        {record.confirmedByName ? ` · 审核医生：${record.confirmedByName}` : ""}
                      </p>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-[var(--muted)]">还没有治疗记录。</p>
                )}
              </div>
            </article>
          </section>
        </>
      )}
    </WorkspaceShell>
  );
}
