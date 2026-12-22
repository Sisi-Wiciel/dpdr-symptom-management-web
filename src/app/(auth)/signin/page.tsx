import Link from "next/link";
import { ArrowRight, LockKeyhole, Mail } from "lucide-react";

import { signInAction } from "@/lib/auth/actions";
import { SubmitButton } from "@/components/submit-button";
import { redirectIfAuthenticated } from "@/lib/auth/server";

const demoAccounts = [
  {
    role: "患者账号 (DPDR-001 / 已签同意书)",
    email: "patient.demo@cds.local",
    detail: "用于提交 CDS-S、基线/阶段自评量表、治疗记录并查看趋势。",
  },
  {
    role: "患者账号 (DPDR-002 / 待签 eConsent)",
    email: "patient.case2@cds.local",
    detail: "用于体验首次进入课题的电子知情同意签署拦截。",
  },
  {
    role: "医生账号",
    email: "clinician.demo@cds.local",
    detail: "用于审核治疗记录、处理高危安全预警与录入 HAMA/HAMD。",
  },
  {
    role: "研究助理账号",
    email: "research.demo@cds.local",
    detail: "用于管理受试者编码、入组状态、依从性看板与脱敏导出。",
  },
  {
    role: "项目负责人账号 (PI)",
    email: "pi.demo@cds.local",
    detail: "除研究助理功能外，还可配置课题反馈盲态模式与知情同意文本。",
  },
] as const;

type SignInPageProps = {
  searchParams?: Promise<{
    error?: string;
    next?: string;
  }>;
};

function getErrorMessage(error: string | undefined) {
  switch (error) {
    case "missing":
      return "请输入有效的邮箱和密码。";
    case "invalid":
      return "邮箱或密码错误，请重试。";
    case "locked":
      return "登录失败次数过多，账户已临时锁定 15 分钟，请稍后再试或联系管理员重置。";
    case "inactive":
      return "该账号已被停用，请联系研究助理或项目负责人。";
    case "rate-limited":
      return "当前网络请求过于频繁，请稍后再试。";
    default:
      return null;
  }
}

export default async function SignInPage({ searchParams }: SignInPageProps) {
  await redirectIfAuthenticated();

  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const nextPath = resolvedSearchParams?.next ?? "";
  const errorMessage = getErrorMessage(resolvedSearchParams?.error);
  const showDemoAccounts = process.env.SHOW_DEMO_ACCOUNTS === "true";

  return (
    <main className="min-h-screen px-4 py-8 md:px-8">
      <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-[0.92fr_1.08fr]">
        <section className="surface-card-strong rounded-[40px] p-8 md:p-10">
          <span className="eyebrow">Clinical Research Sign-in</span>
          <div className="mt-8 space-y-5">
            <h1 className="display-heading text-5xl font-semibold leading-none text-[var(--ink)]">
              受控访问、会话吊销与全程审计。
            </h1>
            <p className="max-w-xl text-base leading-7 text-[var(--muted)] md:text-lg">
              登录后会按角色自动进入患者端、医生端或研究端。系统已启用密码锁定、IP 限流、服务端 Token 版本校验及医疗敏感数据脱敏隔离。
            </p>
          </div>
          <div className="mt-10 flex flex-wrap gap-3">
            <Link href="/" className="pill pill-secondary">
              返回首页
            </Link>
            {showDemoAccounts ? (
              <a href="#demo-accounts" className="pill pill-primary gap-2">
                查看演示账号
                <ArrowRight className="h-4 w-4" />
              </a>
            ) : null}
          </div>
        </section>

        <section className="surface-card rounded-[40px] p-8 md:p-10">
          <div className="grid gap-6 md:grid-cols-[1fr_auto]">
            <div className="space-y-4">
              <h2 className="text-2xl font-semibold text-[var(--ink)]">邮箱 + 密码登录</h2>
              <p className="text-sm leading-6 text-[var(--muted)]">
                使用加密密码哈希校验与 httpOnly 会话 Cookie，退出登录即在服务端立即吊销旧会话。
              </p>
            </div>
            <span className="rounded-full border border-[var(--line)] bg-white/70 px-4 py-2 text-sm text-[var(--muted)]">
              auth hardened
            </span>
          </div>

          <form action={signInAction} className="mt-10 space-y-5">
            <input type="hidden" name="next" value={nextPath} />
            <label className="block space-y-3">
              <span className="text-sm font-semibold text-[var(--ink)]">邮箱</span>
              <div className="flex items-center gap-3 rounded-[24px] border border-[var(--line)] bg-white/80 px-4 py-4">
                <Mail className="h-5 w-5 text-[var(--muted)]" />
                <input
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  className="w-full border-none bg-transparent text-base outline-none placeholder:text-[var(--muted)]"
                  placeholder="name@study-site.org"
                />
              </div>
            </label>
            <label className="block space-y-3">
              <span className="text-sm font-semibold text-[var(--ink)]">密码</span>
              <div className="flex items-center gap-3 rounded-[24px] border border-[var(--line)] bg-white/80 px-4 py-4">
                <LockKeyhole className="h-5 w-5 text-[var(--muted)]" />
                <input
                  name="password"
                  type="password"
                  required
                  autoComplete="current-password"
                  className="w-full border-none bg-transparent text-base outline-none placeholder:text-[var(--muted)]"
                  placeholder="请输入密码"
                />
              </div>
            </label>

            {errorMessage ? (
              <p className="rounded-[20px] border border-[rgba(191,111,63,0.3)] bg-[rgba(191,111,63,0.1)] px-4 py-3 text-sm font-medium text-[var(--accent-ink)]">
                {errorMessage}
              </p>
            ) : null}

            <SubmitButton pendingText="登录验证中..." className="pill pill-primary w-full justify-center">
              登录并进入工作台
            </SubmitButton>
          </form>

          {showDemoAccounts ? (
            <div id="demo-accounts" className="mt-10 grid gap-3">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
                本地演示账号（仅在 SHOW_DEMO_ACCOUNTS=true 时显示，密码由 SEED_DEMO_PASSWORD 配置）
              </p>
              {demoAccounts.map((account) => (
                <div key={account.email} className="rounded-[22px] border border-[var(--line)] bg-white/70 px-5 py-4">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-sm font-semibold text-[var(--ink)]">{account.role}</p>
                      <p className="mt-1 text-xs leading-5 text-[var(--muted)]">{account.detail}</p>
                    </div>
                    <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-[var(--accent-warm)]" />
                  </div>
                  <p className="mt-2 text-sm text-[var(--ink)]">邮箱：{account.email}</p>
                </div>
              ))}
            </div>
          ) : null}
        </section>
      </div>
    </main>
  );
}
