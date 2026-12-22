"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLink } from "lucide-react";
import type { ReactNode } from "react";

import { signOutAction } from "@/lib/auth/actions";

export type WorkspaceShellNavItem = {
  label: string;
  href: string;
  detail: string;
};

export type WorkspaceProjectOption = {
  id: string;
  title: string;
};

type WorkspaceShellProps = {
  badge: string;
  title: string;
  description: string;
  activeHref: string;
  navItems: WorkspaceShellNavItem[];
  projects?: WorkspaceProjectOption[];
  activeProjectId?: string | null;
  viewer?: {
    displayName: string;
    email: string;
    roleLabel: string;
  };
  children: ReactNode;
};

export function WorkspaceShell({
  badge,
  title,
  description,
  activeHref,
  navItems,
  projects,
  activeProjectId,
  viewer,
  children,
}: WorkspaceShellProps) {
  const router = useRouter();

  return (
    <div className="min-h-screen px-4 py-6 md:px-8">
      <div className="mx-auto grid max-w-7xl gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="surface-card flex flex-col gap-6 rounded-[32px] p-6 lg:sticky lg:top-6 lg:h-[calc(100vh-3rem)] lg:overflow-y-auto">
          <div className="space-y-4">
            <Link href="/" className="text-sm font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">
              返回官网
            </Link>
            <div className="space-y-3">
              <span className="eyebrow">{badge}</span>
              <div>
                <h1 className="display-heading text-3xl font-semibold text-[var(--ink)]">{title}</h1>
                <p className="mt-3 text-sm leading-6 text-[var(--muted)]">{description}</p>
              </div>
            </div>
          </div>

          {projects && projects.length > 0 ? (
            <div className="rounded-[22px] border border-[var(--line)] bg-white/70 px-4 py-3">
              <label htmlFor="workspace-project-switcher" className="block text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                当前课题
              </label>
              {projects.length > 1 ? (
                <select
                  id="workspace-project-switcher"
                  value={activeProjectId ?? projects[0].id}
                  onChange={(event) => {
                    const nextProjectId = event.target.value;
                    router.push(`${activeHref}?project=${encodeURIComponent(nextProjectId)}`);
                  }}
                  className="mt-2 w-full rounded-[14px] border border-[var(--line)] bg-white px-3 py-2 text-sm font-medium text-[var(--ink)] outline-none"
                >
                  {projects.map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.title}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="mt-1.5 text-sm font-semibold text-[var(--ink)]">{projects[0].title}</p>
              )}
            </div>
          ) : null}

          <nav className="space-y-3">
            {navItems.map((item) => {
              const active = item.href === activeHref;

              return (
                <Link
                  key={item.href}
                  href={activeProjectId ? `${item.href}?project=${encodeURIComponent(activeProjectId)}` : item.href}
                  className={`block rounded-[24px] border px-4 py-4 transition ${
                    active
                      ? "border-transparent bg-[var(--ink)] text-white"
                      : "border-[var(--line)] bg-white/50 text-[var(--ink)] hover:bg-white/80"
                  }`}
                >
                  <p className="text-sm font-semibold">{item.label}</p>
                  <p className={`mt-2 text-sm leading-6 ${active ? "text-white/72" : "text-[var(--muted)]"}`}>
                    {item.detail}
                  </p>
                </Link>
              );
            })}
          </nav>

          {viewer ? (
            <div className="mt-auto rounded-[24px] border border-[var(--line)] bg-white/70 px-4 py-4">
              <p className="text-sm font-semibold text-[var(--ink)]">{viewer.displayName}</p>
              <p className="mt-1 break-all text-xs text-[var(--muted)]">{viewer.email}</p>
              <p className="mt-3 text-xs font-semibold uppercase tracking-[0.16em] text-[var(--accent-warm)]">{viewer.roleLabel}</p>
              <form action={signOutAction} className="mt-4">
                <button
                  type="submit"
                  className="w-full rounded-[18px] border border-[var(--line)] bg-white px-4 py-3 text-sm font-semibold text-[var(--ink)] transition hover:bg-[var(--surface)]"
                >
                  退出登录
                </button>
              </form>
            </div>
          ) : null}

          <a
            href="https://home.depersonalization.site"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between rounded-[24px] border border-[var(--line)] bg-white/50 px-4 py-4 text-sm transition hover:bg-white/80"
          >
            <div>
              <p className="font-semibold text-[var(--ink)]">人格解体之家</p>
              <p className="mt-1 text-xs leading-5 text-[var(--muted)]">招募发布 · 研究进展</p>
            </div>
            <ExternalLink className="h-4 w-4 shrink-0 text-[var(--muted)]" />
          </a>
        </aside>
        <main className="min-w-0 space-y-6">{children}</main>
      </div>
    </div>
  );
}
