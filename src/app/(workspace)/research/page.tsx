import { UserRole } from "@prisma/client";

import {
  enrollPatientAction,
  resetPatientPasswordAction,
  updateEnrollmentAction,
  updateProjectSettingsAction,
} from "@/app/(workspace)/research/actions";
import { StatusBanner } from "@/components/status-banner";
import { WorkspaceShell } from "@/components/workspace-shell";
import { requireViewerSession } from "@/lib/auth/server";
import { getRoleLabel } from "@/lib/auth/session";
import { getResearchWorkspaceData } from "@/lib/dashboard-data";
import { getNavItemsForRole } from "@/lib/workspace-nav";

function formatDate(value: Date | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(value);
}

type ResearchPageProps = {
  searchParams?: Promise<{
    project?: string;
    enrolled?: string;
    updated?: string;
    error?: string;
  }>;
};

export default async function ResearchPage({ searchParams }: ResearchPageProps) {
  const session = await requireViewerSession(
    [UserRole.RESEARCH_ASSISTANT, UserRole.PROJECT_OWNER, UserRole.PLATFORM_ADMIN],
    "/research",
  );
  const resolved = searchParams ? await searchParams : {};
  const data = await getResearchWorkspaceData(session.sub, session.role, resolved.project);

  const errorMessages: Record<string, string> = {
    "enroll-invalid": "请填写合法邮箱、姓名和受试者编码（3-24 位大写字母/数字/短横线）。",
    "subject-code-taken": "该受试者编码在当前课题中已存在。",
    "email-not-patient": "该邮箱已属于非患者角色账号，无法以受试者身份入组。",
    "password-required": "新建受试者账号时请设置至少 8 位初始密码。",
    "password-invalid": "新密码长度须在 8–128 位之间。",
    "update-invalid": "入组状态更新参数无效。",
    "settings-invalid": "课题配置参数无效，请检查补录天数与同意书正文长度。",
    "owner-required": "仅项目负责人 (PI) 或平台管理员可修改课题配置。",
    forbidden: "无权执行该操作。",
  };

  const banner = resolved.enrolled
    ? { tone: "success" as const, title: `受试者 ${resolved.enrolled} 已入组`, message: "已生成课题归属与审计记录。" }
    : resolved.updated === "enrollment"
      ? { tone: "success" as const, title: "入组状态已更新", message: "若停用账号，其历史会话已立即吊销。" }
      : resolved.updated === "password"
        ? { tone: "success" as const, title: "密码已重置并吊销旧会话", message: "已解除可能的失败锁定状态。" }
        : resolved.updated === "settings"
          ? { tone: "success" as const, title: "课题规则已更新", message: "反馈模式、补录窗口及知情同意版本已生效。" }
          : resolved.error && errorMessages[resolved.error]
            ? { tone: "error" as const, title: "操作未完成", message: errorMessages[resolved.error] }
            : null;

  const activeProject = data.activeProject;
  const overdueCount = data.roster.filter((item) => item.isOverdue).length;

  return (
    <WorkspaceShell
      badge="Research operations"
      title="研究管理端"
      description="脱敏受试者编码管理、eConsent 状态追踪、逾期随访看板、课题盲态配置与审计导出。"
      activeHref="/research"
      navItems={getNavItemsForRole(session.role)}
      projects={data.projects.map((p) => ({ id: p.id, title: p.title }))}
      activeProjectId={activeProject?.id ?? null}
      viewer={{
        displayName: session.displayName,
        email: session.email,
        roleLabel: getRoleLabel(session.role),
      }}
    >
      {banner ? <StatusBanner tone={banner.tone} title={banner.title} message={banner.message} /> : null}

      {activeProject ? (
        <>
          <section className="grid gap-4 md:grid-cols-4">
            <div className="surface-card rounded-[24px] p-5">
              <p className="text-xs uppercase tracking-[0.14em] text-[var(--muted)]">入组受试者</p>
              <p className="display-heading mt-2 text-3xl font-semibold text-[var(--ink)]">{data.roster.length}</p>
            </div>
            <div className="surface-card rounded-[24px] p-5">
              <p className="text-xs uppercase tracking-[0.14em] text-[var(--muted)]">近 3 日逾期未打卡</p>
              <p className="display-heading mt-2 text-3xl font-semibold text-[var(--accent-warm)]">{overdueCount}</p>
            </div>
            <div className="surface-card rounded-[24px] p-5">
              <p className="text-xs uppercase tracking-[0.14em] text-[var(--muted)]">待处置安全预警</p>
              <p className="display-heading mt-2 text-3xl font-semibold text-[#b91c1c]">{data.openAlertCount}</p>
            </div>
            <div className="surface-card rounded-[24px] p-5">
              <p className="text-xs uppercase tracking-[0.14em] text-[var(--muted)]">患者反馈模式</p>
              <p className="mt-2 text-sm font-semibold text-[var(--accent-ink)]">{activeProject.feedbackMode}</p>
            </div>
          </section>

          <section className="surface-card rounded-[32px] p-6 md:p-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <span className="eyebrow">Anonymized export</span>
                <h2 className="mt-3 text-2xl font-semibold text-[var(--ink)]">脱敏科研数据导出</h2>
                <p className="mt-1 text-sm text-[var(--muted)]">
                  仅输出受试者编码（不含姓名与邮箱），内置 CSV 公式注入防护，每次导出自动写入审计日志。
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <a
                  href={`/api/research/export?projectId=${encodeURIComponent(activeProject.id)}&dataset=responses`}
                  className="pill pill-primary"
                >
                  导出量表数据 CSV
                </a>
                <a
                  href={`/api/research/export?projectId=${encodeURIComponent(activeProject.id)}&dataset=treatments`}
                  className="pill pill-secondary"
                >
                  导出治疗台账 CSV
                </a>
                <a
                  href={`/api/research/export?projectId=${encodeURIComponent(activeProject.id)}&dataset=dictionary`}
                  className="pill pill-secondary"
                >
                  导出数据字典 CSV
                </a>
              </div>
            </div>
          </section>

          <section className="grid gap-6 xl:grid-cols-[1.25fr_0.75fr]">
            <article className="surface-card rounded-[32px] p-6 md:p-8">
              <span className="eyebrow">Subject roster</span>
              <h2 className="mt-3 text-2xl font-semibold text-[var(--ink)]">受试者编码与依从性看板</h2>
              <div className="mt-5 space-y-4">
                {data.roster.length > 0 ? (
                  data.roster.map((row) => (
                    <div key={row.membershipId} className="rounded-[22px] border border-[var(--line)] bg-white/75 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-semibold text-[var(--ink)]">{row.subjectCode}</span>
                          <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--accent-ink)]">
                            {row.enrollmentStatus}
                          </span>
                          {!row.isActive ? (
                            <span className="rounded-full bg-gray-200 px-2.5 py-0.5 text-xs font-semibold text-gray-700">
                              已停用
                            </span>
                          ) : null}
                          {row.isOverdue ? (
                            <span className="rounded-full bg-[#fef3c7] px-2.5 py-0.5 text-xs font-semibold text-[#92400e]">
                              逾期提醒
                            </span>
                          ) : null}
                        </div>
                        <span className="text-xs text-[var(--muted)]">
                          eConsent：{row.hasSignedConsent ? `已签 (${formatDate(row.consentSignedAt)})` : "未签署"}
                        </span>
                      </div>

                      <p className="text-xs text-[var(--muted)]">
                        最近 CDS-S：{formatDate(row.lastDailyDate)} · 近 7 天打卡：{row.recent7dDailyCount} 次 · 已完成量表：
                        {row.completedScaleCodes.length > 0 ? row.completedScaleCodes.join(", ") : "暂无"}
                      </p>

                      <form action={updateEnrollmentAction} className="flex flex-wrap items-center gap-2">
                        <input type="hidden" name="projectId" value={activeProject.id} />
                        <input type="hidden" name="membershipId" value={row.membershipId} />
                        <select
                          name="enrollmentStatus"
                          defaultValue={row.enrollmentStatus}
                          className="rounded-[12px] border border-[var(--line)] bg-white px-2.5 py-1.5 text-xs"
                        >
                          <option value="SCREENING">筛选期 (SCREENING)</option>
                          <option value="ACTIVE">随访中 (ACTIVE)</option>
                          <option value="COMPLETED">已完成 (COMPLETED)</option>
                          <option value="WITHDRAWN">已脱落/退出 (WITHDRAWN)</option>
                        </select>
                        <select
                          name="isActive"
                          defaultValue={String(row.isActive)}
                          className="rounded-[12px] border border-[var(--line)] bg-white px-2.5 py-1.5 text-xs"
                        >
                          <option value="true">账号启用</option>
                          <option value="false">停用并吊销会话</option>
                        </select>
                        <input
                          name="withdrawalReason"
                          defaultValue={row.withdrawalReason ?? ""}
                          placeholder="退出/变更原因（选填）"
                          className="min-w-[160px] flex-1 rounded-[12px] border border-[var(--line)] bg-white px-2.5 py-1.5 text-xs"
                        />
                        <button type="submit" className="rounded-full bg-[var(--ink)] px-3 py-1.5 text-xs font-semibold text-white">
                          保存状态
                        </button>
                      </form>

                      <form action={resetPatientPasswordAction} className="flex flex-wrap items-center gap-2 border-t border-[var(--line)] pt-2">
                        <input type="hidden" name="projectId" value={activeProject.id} />
                        <input type="hidden" name="userId" value={row.userId} />
                        <input
                          type="password"
                          name="newPassword"
                          required
                          minLength={8}
                          placeholder="重置临时密码（≥8位，立即吊销旧会话）"
                          className="min-w-[220px] flex-1 rounded-[12px] border border-[var(--line)] bg-white px-2.5 py-1.5 text-xs"
                        />
                        <button type="submit" className="rounded-full border border-[var(--line)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--ink)]">
                          重置密码
                        </button>
                      </form>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-[var(--muted)]">当前课题尚无受试者入组。</p>
                )}
              </div>
            </article>

            <article className="surface-card rounded-[32px] p-6 md:p-8">
              <span className="eyebrow">Enroll subject</span>
              <h2 className="mt-3 text-2xl font-semibold text-[var(--ink)]">新增/分配受试者</h2>
              <p className="mt-2 text-xs leading-5 text-[var(--muted)]">
                支持新建受试者账号或将已有患者邮箱加入本课题，并分配唯一脱敏编码。
              </p>
              <form action={enrollPatientAction} className="mt-5 space-y-3">
                <input type="hidden" name="projectId" value={activeProject.id} />
                <input
                  name="subjectCode"
                  required
                  placeholder="受试者编码，如 DPDR-003"
                  className="w-full rounded-[14px] border border-[var(--line)] bg-white px-3.5 py-2.5 text-sm outline-none"
                />
                <input
                  name="displayName"
                  required
                  placeholder="受试者显示名/内部代号"
                  className="w-full rounded-[14px] border border-[var(--line)] bg-white px-3.5 py-2.5 text-sm outline-none"
                />
                <input
                  name="email"
                  type="email"
                  required
                  placeholder="登录邮箱"
                  className="w-full rounded-[14px] border border-[var(--line)] bg-white px-3.5 py-2.5 text-sm outline-none"
                />
                <input
                  name="initialPassword"
                  type="password"
                  minLength={8}
                  placeholder="初始密码（新建账号必填，≥8位）"
                  className="w-full rounded-[14px] border border-[var(--line)] bg-white px-3.5 py-2.5 text-sm outline-none"
                />
                <button type="submit" className="pill pill-primary w-full justify-center">
                  入组并分配编码
                </button>
              </form>
            </article>
          </section>

          {data.canManageSettings ? (
            <section className="surface-card rounded-[32px] p-6 md:p-8">
              <span className="eyebrow">PI protocol settings</span>
              <h2 className="mt-3 text-2xl font-semibold text-[var(--ink)]">课题规则与电子知情同意配置</h2>
              <form action={updateProjectSettingsAction} className="mt-5 space-y-4">
                <input type="hidden" name="projectId" value={activeProject.id} />
                <div className="grid gap-4 md:grid-cols-3">
                  <label className="block space-y-1.5 text-sm">
                    <span className="font-semibold text-[var(--ink)]">患者端反馈模式</span>
                    <select
                      name="feedbackMode"
                      defaultValue={activeProject.feedbackMode}
                      className="w-full rounded-[14px] border border-[var(--line)] bg-white px-3 py-2.5 text-sm"
                    >
                      <option value="TREND_7D">显示最近 7 条趋势与分值</option>
                      <option value="TREND_30D">显示最近 30 条趋势与分值</option>
                      <option value="COMPLETION_ONLY">低刺激：仅显示打卡完成状态</option>
                      <option value="BLIND_HIDDEN">盲态：完全隐藏分值与曲线</option>
                    </select>
                  </label>
                  <label className="block space-y-1.5 text-sm">
                    <span className="font-semibold text-[var(--ink)]">允许补录天数</span>
                    <input
                      type="number"
                      name="allowBackfillDays"
                      min={0}
                      max={90}
                      defaultValue={activeProject.allowBackfillDays}
                      className="w-full rounded-[14px] border border-[var(--line)] bg-white px-3 py-2.5 text-sm"
                    />
                  </label>
                  <label className="block space-y-1.5 text-sm">
                    <span className="font-semibold text-[var(--ink)]">知情同意版本号</span>
                    <input
                      name="consentVersion"
                      required
                      maxLength={32}
                      defaultValue={activeProject.consentVersion}
                      className="w-full rounded-[14px] border border-[var(--line)] bg-white px-3 py-2.5 text-sm"
                    />
                  </label>
                </div>

                <label className="flex items-center gap-2 text-sm text-[var(--ink)]">
                  <input
                    type="checkbox"
                    name="allowSingleFormalPerDay"
                    defaultChecked={activeProject.allowSingleFormalPerDay}
                    className="h-4 w-4 accent-[var(--accent)]"
                  />
                  每日仅保留首份为“正式记录”，同日后续提交自动归为“补充记录”
                </label>

                <input
                  name="consentTitle"
                  required
                  maxLength={120}
                  defaultValue={activeProject.consentTitle}
                  className="w-full rounded-[14px] border border-[var(--line)] bg-white px-3.5 py-2.5 text-sm"
                />
                <textarea
                  name="consentBody"
                  required
                  rows={6}
                  defaultValue={activeProject.consentBody}
                  className="w-full rounded-[14px] border border-[var(--line)] bg-white px-3.5 py-2.5 text-sm leading-6"
                />
                <button type="submit" className="pill pill-primary">
                  保存课题配置
                </button>
              </form>
            </section>
          ) : null}
        </>
      ) : (
        <section className="surface-card rounded-[32px] p-8">
          <p className="text-sm text-[var(--muted)]">当前账号还没有被分配到任何研究课题。</p>
        </section>
      )}
    </WorkspaceShell>
  );
}
