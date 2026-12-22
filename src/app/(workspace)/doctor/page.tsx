import { UserRole } from "@prisma/client";

import {
  resolveSafetyAlertAction,
  reviewTreatmentRecordAction,
} from "@/app/(workspace)/doctor/actions";
import { ClinicianScaleForm } from "@/components/clinician-scale-form";
import { StatusBanner } from "@/components/status-banner";
import { WorkspaceShell } from "@/components/workspace-shell";
import { requireViewerSession } from "@/lib/auth/server";
import { getRoleLabel } from "@/lib/auth/session";
import { getDoctorWorkspaceData } from "@/lib/dashboard-data";
import { getShanghaiDateString } from "@/lib/date-utils";
import { getInstrumentDefinitionByCode } from "@/lib/instrument-catalog";
import { getNavItemsForRole } from "@/lib/workspace-nav";

function formatDate(value: Date) {
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(value);
}

type DoctorPageProps = {
  searchParams?: Promise<{
    project?: string;
    reviewed?: string;
    scaleSaved?: string;
    score?: string;
    alertUpdated?: string;
    error?: string;
  }>;
};

export default async function DoctorPage({ searchParams }: DoctorPageProps) {
  const session = await requireViewerSession([UserRole.CLINICIAN], "/doctor");
  const resolved = searchParams ? await searchParams : {};
  const data = await getDoctorWorkspaceData(session.sub, resolved.project);
  const todayYmd = getShanghaiDateString();

  const banner = resolved.reviewed
    ? { tone: "success" as const, title: "审核已保存", message: "治疗修订版本与完整审计轨迹已写入。" }
    : resolved.scaleSaved
      ? {
          tone: "success" as const,
          title: `${resolved.scaleSaved} 他评结果已保存`,
          message: `总分：${resolved.score ?? "--"}，结果已同步关联到受试者档案。`,
        }
      : resolved.alertUpdated
        ? { tone: "success" as const, title: "安全预警状态已更新", message: "处置记录已写入审计日志。" }
        : resolved.error
          ? {
              tone: "error" as const,
              title: "操作未完成",
              message:
                resolved.error === "version-conflict"
                  ? "该记录已被其他医生更新（版本冲突），请刷新页面后再审核。"
                  : resolved.error === "forbidden"
                    ? "您没有权限操作该课题记录。"
                    : "请检查填写内容后重试。",
            }
          : null;

  return (
    <WorkspaceShell
      badge="Clinician review"
      title="医生端"
      description="脱敏展示受试者编码（隐藏邮箱），支持安全预警处理、治疗乐观锁审核与 HAMA/HAMD 正式他评。"
      activeHref="/doctor"
      navItems={getNavItemsForRole(session.role)}
      projects={data.projects}
      activeProjectId={data.activeProject?.id ?? null}
      viewer={{
        displayName: session.displayName,
        email: session.email,
        roleLabel: getRoleLabel(session.role),
      }}
    >
      {banner ? <StatusBanner tone={banner.tone} title={banner.title} message={banner.message} /> : null}

      {data.openSafetyAlerts.length > 0 ? (
        <section className="rounded-[32px] border-2 border-[#b91c1c]/40 bg-[#fef2f2] p-6 md:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="rounded-full bg-[#b91c1c] px-3 py-1 text-xs font-semibold text-white">
                高危安全预警 · {data.openSafetyAlerts.length}
              </span>
              <h2 className="mt-3 text-2xl font-semibold text-[#7f1d1d]">待处置风险事件（自杀条目 / SAE）</h2>
            </div>
          </div>
          <div className="mt-5 space-y-4">
            {data.openSafetyAlerts.map((alert) => (
              <form
                key={alert.id}
                action={resolveSafetyAlertAction}
                className="rounded-[22px] border border-[#b91c1c]/25 bg-white p-5 space-y-3"
              >
                <input type="hidden" name="alertId" value={alert.id} />
                <input type="hidden" name="projectId" value={data.activeProject?.id ?? ""} />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-[#7f1d1d]">
                    {alert.subjectCode} · {alert.triggerRule} ({alert.severity})
                  </p>
                  <span className="text-xs text-[var(--muted)]">{formatDate(alert.createdAt)}</span>
                </div>
                <p className="text-sm text-[var(--ink)]">{alert.summary}</p>
                <input
                  name="resolutionNote"
                  required
                  maxLength={1000}
                  placeholder="填写临床评估与处置记录（如：已电话随访，转介门诊急诊评估）"
                  className="w-full rounded-[14px] border border-[var(--line)] px-4 py-2.5 text-sm outline-none"
                />
                <div className="flex flex-wrap gap-2">
                  <button name="status" value="ACKNOWLEDGED" type="submit" className="pill pill-secondary">
                    标记已知悉跟进中
                  </button>
                  <button name="status" value="RESOLVED" type="submit" className="pill pill-primary">
                    完成处置并关闭
                  </button>
                </div>
              </form>
            ))}
          </div>
        </section>
      ) : null}

      <section className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <article className="surface-card rounded-[32px] p-6 md:p-8">
          <div className="flex items-end justify-between gap-4">
            <div>
              <span className="eyebrow">Review queue</span>
              <h2 className="mt-3 text-2xl font-semibold text-[var(--ink)]">待审核治疗记录</h2>
              <p className="mt-1 text-sm text-[var(--muted)]">
                {data.activeProject ? `${data.activeProject.title} · 仅展示脱敏受试者编码` : "当前医生账号尚未加入任何课题"}
              </p>
            </div>
            <span className="rounded-full border border-[var(--line)] bg-white/70 px-4 py-2 text-xs font-semibold text-[var(--muted)]">
              {data.pendingRecords.length} pending
            </span>
          </div>

          <div className="mt-6 space-y-4">
            {data.pendingRecords.length > 0 ? (
              data.pendingRecords.map((item) => (
                <form
                  key={item.id}
                  action={reviewTreatmentRecordAction}
                  className="rounded-[24px] border border-[var(--line)] bg-white/70 p-5 space-y-3"
                >
                  <input type="hidden" name="recordId" value={item.id} />
                  <input type="hidden" name="projectId" value={data.activeProject?.id ?? ""} />
                  <input type="hidden" name="expectedVersion" value={item.latestVersion} />

                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-base font-semibold text-[var(--ink)]">{item.subjectCode}</p>
                      <p className="mt-1 text-xs text-[var(--muted)]">
                        {item.projectTitle} · 修订 v{item.latestVersion}
                      </p>
                    </div>
                    <span className="rounded-full bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-ink)]">
                      {item.confirmationStatus}
                    </span>
                  </div>

                  <div className="grid gap-3 md:grid-cols-2">
                    <select
                      name="modality"
                      defaultValue={item.modality}
                      className="rounded-[14px] border border-[var(--line)] bg-white px-3 py-2.5 text-sm outline-none"
                    >
                      <option value="MEDICATION">药物治疗</option>
                      <option value="PHYSICAL_THERAPY">物理治疗</option>
                      <option value="PSYCHOTHERAPY">心理治疗</option>
                      <option value="SELF_COPING">自我应对</option>
                    </select>
                    <select
                      name="adverseEventSeverity"
                      defaultValue={item.adverseEventSeverity}
                      className="rounded-[14px] border border-[var(--line)] bg-white px-3 py-2.5 text-sm outline-none"
                    >
                      <option value="NONE">不良反应：无</option>
                      <option value="MILD">不良反应：轻度</option>
                      <option value="MODERATE">不良反应：中度</option>
                      <option value="SEVERE">不良反应：重度</option>
                      <option value="SAE">不良反应：SAE</option>
                    </select>
                  </div>

                  <div className="grid gap-3 md:grid-cols-2">
                    <input
                      name="medicationName"
                      required
                      maxLength={100}
                      defaultValue={item.medicationName}
                      className="rounded-[14px] border border-[var(--line)] bg-white px-3 py-2.5 text-sm outline-none"
                    />
                    <input
                      name="singleDose"
                      required
                      maxLength={60}
                      defaultValue={item.singleDose}
                      className="rounded-[14px] border border-[var(--line)] bg-white px-3 py-2.5 text-sm outline-none"
                    />
                  </div>

                  <input
                    name="instructions"
                    required
                    maxLength={200}
                    defaultValue={item.instructions}
                    className="w-full rounded-[14px] border border-[var(--line)] bg-white px-3 py-2.5 text-sm outline-none"
                  />

                  <textarea
                    name="adverseEffects"
                    rows={2}
                    maxLength={500}
                    defaultValue={item.adverseEffectsText}
                    className="w-full rounded-[14px] border border-[var(--line)] bg-white px-3 py-2.5 text-sm outline-none"
                  />

                  <textarea
                    name="notes"
                    rows={2}
                    maxLength={1000}
                    defaultValue={item.notes ?? ""}
                    placeholder="备注"
                    className="w-full rounded-[14px] border border-[var(--line)] bg-white px-3 py-2.5 text-sm outline-none"
                  />

                  <input
                    name="changeReason"
                    maxLength={500}
                    placeholder="审核/更正说明（选填，将写入审计日志）"
                    className="w-full rounded-[14px] border border-[var(--line)] bg-white px-3 py-2.5 text-sm outline-none"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-[var(--muted)]">
                    <p>最近更新：{formatDate(item.updatedAt)}</p>
                    <div className="flex flex-wrap gap-2">
                      <button name="decision" value="CONFIRMED" type="submit" className="pill pill-secondary">
                        确认无误
                      </button>
                      <button name="decision" value="CORRECTED" type="submit" className="pill pill-primary">
                        更正后保存
                      </button>
                    </div>
                  </div>
                </form>
              ))
            ) : (
              <p className="text-sm text-[var(--muted)]">当前没有待审核治疗记录。</p>
            )}
          </div>
        </article>

        <article className="surface-card rounded-[32px] p-6 md:p-8">
          <span className="eyebrow">Recent assessments</span>
          <h2 className="mt-3 text-2xl font-semibold text-[var(--ink)]">近期量表提交</h2>
          <div className="mt-5 space-y-3">
            {data.recentResponses.length > 0 ? (
              data.recentResponses.map((response) => (
                <div key={response.id} className="rounded-[20px] border border-[var(--line)] bg-white/70 px-4 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[var(--ink)]">
                        {response.subjectCode} · {response.instrumentCode}
                      </p>
                      <p className="mt-1 text-xs text-[var(--muted)]">{formatDate(response.entryDate)}</p>
                    </div>
                    <span className="display-heading text-2xl font-semibold text-[var(--accent-ink)]">
                      {response.totalScore?.toFixed(1) ?? "--"}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-[var(--muted)]">
                    {response.status}
                    {response.isBackfilled ? " · 补录" : ""}
                    {response.subscaleScores
                      ? ` · 因子: ${Object.entries(response.subscaleScores)
                          .map(([k, v]) => `${k}=${v}`)
                          .join(" / ")}`
                      : ""}
                  </p>
                </div>
              ))
            ) : (
              <p className="text-sm text-[var(--muted)]">还没有可供医生查看的量表记录。</p>
            )}
          </div>
        </article>
      </section>

      <section className="surface-card rounded-[32px] p-6 md:p-8">
        <h2 className="text-2xl font-semibold text-[var(--ink)]">临床他评量表录入（HAMA-14 / HAMD-24）</h2>
        <p className="mt-2 text-sm text-[var(--muted)]">
          评定结果将自动计算总分与因子分（HAMD 第 14 题支持不适用排除，第 3 题 ≥ 2 触发高危自杀预警）。
        </p>
        <div className="mt-6 space-y-4">
          {data.activeProject && data.clinicianScales.length > 0 ? (
            data.clinicianScales.map((scale) => {
              const def = getInstrumentDefinitionByCode(scale.code);
              if (!def) return null;
              return (
                <ClinicianScaleForm
                  key={scale.code}
                  projectId={data.activeProject!.id}
                  instrument={def}
                  instrumentVersionId={scale.versionId}
                  patients={data.enrolledPatients}
                  entryDateDefault={todayYmd}
                />
              );
            })
          ) : (
            <p className="text-sm text-[var(--muted)]">当前课题尚未激活可用的他评量表。</p>
          )}
        </div>
      </section>
    </WorkspaceShell>
  );
}
