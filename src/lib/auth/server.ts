import "server-only";

import { cache } from "react";
import { compare, hash } from "bcryptjs";
import { UserRole } from "@prisma/client";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import {
  checkSignInRateLimit,
  getRequestAuditMeta,
  resetSignInRateLimit,
  type RequestAuditMeta,
} from "@/lib/auth/rate-limit";
import {
  getDefaultPathForRole,
  getSessionMaxAgeForRole,
  isRoleAllowedForPath,
  normalizeNextPath,
  SESSION_COOKIE_NAME,
  signSessionToken,
  type ViewerSession,
  verifySessionToken,
} from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";

const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;

// Pre-computed dummy bcrypt hash to equalize comparison timing when user does not exist
const DUMMY_BCRYPT_HASH = "$2b$10$CwTycUXWue0Thq9StjUM0uJ8u5y8Q7xY7f1B8zL9w3tN2sP6qK4mS";

export type AuthFailureReason = "invalid" | "locked" | "inactive" | "rate-limited";

export type AuthResult =
  | {
      ok: true;
      user: {
        id: string;
        email: string;
        displayName: string;
        primaryRole: UserRole;
        tokenVersion: number;
      };
    }
  | {
      ok: false;
      reason: AuthFailureReason;
    };

function buildSignInRedirect(nextPath?: string | null) {
  const normalizedNext = normalizeNextPath(nextPath);

  if (!normalizedNext) {
    return "/signin";
  }

  const params = new URLSearchParams({ next: normalizedNext });
  return `/signin?${params.toString()}`;
}

export async function createViewerSession(user: {
  id: string;
  primaryRole: UserRole;
  tokenVersion: number;
}) {
  const maxAge = getSessionMaxAgeForRole(user.primaryRole);
  const token = await signSessionToken({
    userId: user.id,
    tokenVersion: user.tokenVersion,
    maxAgeSeconds: maxAge,
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  });
}

export async function clearViewerSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function revokeViewerSession() {
  const session = await getViewerSession();
  const meta = await getRequestAuditMeta();

  if (session) {
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: session.sub },
        data: { tokenVersion: { increment: 1 } },
      });

      await tx.auditEvent.create({
        data: {
          actorId: session.sub,
          actorRole: session.role,
          action: "auth.signout",
          entityType: "User",
          entityId: session.sub,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      });
    });
  }

  await clearViewerSessionCookie();
}

export const getViewerSession = cache(async (): Promise<ViewerSession | null> => {
  const cookieStore = await cookies();
  const tokenPayload = await verifySessionToken(cookieStore.get(SESSION_COOKIE_NAME)?.value);

  if (!tokenPayload) {
    return null;
  }

  const user = await prisma.user.findUnique({
    where: { id: tokenPayload.sub },
    select: {
      id: true,
      email: true,
      displayName: true,
      primaryRole: true,
      isActive: true,
      tokenVersion: true,
    },
  });

  if (!user || !user.isActive || user.tokenVersion !== tokenPayload.ver) {
    return null;
  }

  return {
    sub: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.primaryRole,
    tokenVersion: user.tokenVersion,
  };
});

export async function requireViewerSession(allowedRoles?: UserRole[], nextPath?: string) {
  const session = await getViewerSession();

  if (!session) {
    redirect(buildSignInRedirect(nextPath));
  }

  if (allowedRoles && !allowedRoles.includes(session.role)) {
    redirect(getDefaultPathForRole(session.role));
  }

  return session;
}

export async function redirectIfAuthenticated() {
  const session = await getViewerSession();

  if (session) {
    redirect(getDefaultPathForRole(session.role));
  }
}

export async function hashPassword(plainPassword: string): Promise<string> {
  return hash(plainPassword, 12);
}

export async function authenticateWithPassword(
  email: string,
  password: string,
  metaOverride?: RequestAuditMeta,
): Promise<AuthResult> {
  const meta = metaOverride ?? (await getRequestAuditMeta());
  const normalizedEmail = email.trim().toLowerCase();
  const rateCheck = checkSignInRateLimit(meta.ipAddress ?? "unknown");

  if (!rateCheck.allowed) {
    await prisma.auditEvent
      .create({
        data: {
          action: "auth.signin_rate_limited",
          entityType: "AuthAttempt",
          entityId: normalizedEmail.slice(0, 120) || "unknown",
          reason: "rate-limited",
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      })
      .catch(() => {});
    return { ok: false, reason: "rate-limited" };
  }

  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: {
      id: true,
      email: true,
      displayName: true,
      primaryRole: true,
      passwordHash: true,
      isActive: true,
      tokenVersion: true,
      failedLoginAttempts: true,
      lockedUntil: true,
    },
  });

  if (!user || !user.passwordHash) {
    await compare(password, DUMMY_BCRYPT_HASH);
    await prisma.auditEvent
      .create({
        data: {
          action: "auth.signin_failed",
          entityType: "AuthAttempt",
          entityId: normalizedEmail.slice(0, 120) || "unknown",
          reason: "invalid-credentials",
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      })
      .catch(() => {});
    return { ok: false, reason: "invalid" };
  }

  if (!user.isActive) {
    await compare(password, DUMMY_BCRYPT_HASH);
    await prisma.auditEvent
      .create({
        data: {
          actorId: user.id,
          actorRole: user.primaryRole,
          action: "auth.signin_failed",
          entityType: "User",
          entityId: user.id,
          reason: "inactive",
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      })
      .catch(() => {});
    return { ok: false, reason: "inactive" };
  }

  const now = new Date();
  if (user.lockedUntil && user.lockedUntil > now) {
    await prisma.auditEvent
      .create({
        data: {
          actorId: user.id,
          actorRole: user.primaryRole,
          action: "auth.signin_failed",
          entityType: "User",
          entityId: user.id,
          reason: "locked",
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      })
      .catch(() => {});
    return { ok: false, reason: "locked" };
  }

  const matches = await compare(password, user.passwordHash);

  if (!matches) {
    const nextAttempts = user.failedLoginAttempts + 1;
    const shouldLock = nextAttempts >= MAX_FAILED_LOGIN_ATTEMPTS;

    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: shouldLock ? 0 : nextAttempts,
          lockedUntil: shouldLock ? new Date(now.getTime() + LOCK_DURATION_MS) : null,
        },
      }),
      prisma.auditEvent.create({
        data: {
          actorId: user.id,
          actorRole: user.primaryRole,
          action: "auth.signin_failed",
          entityType: "User",
          entityId: user.id,
          reason: shouldLock ? "locked-after-max-attempts" : "invalid-password",
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      }),
    ]);

    return { ok: false, reason: shouldLock ? "locked" : "invalid" };
  }

  resetSignInRateLimit(meta.ipAddress ?? "unknown");

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: now,
      },
    }),
    prisma.auditEvent.create({
      data: {
        actorId: user.id,
        actorRole: user.primaryRole,
        action: "auth.signin_succeeded",
        entityType: "User",
        entityId: user.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
    }),
  ]);

  return {
    ok: true,
    user: {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      primaryRole: user.primaryRole,
      tokenVersion: user.tokenVersion,
    },
  };
}

export function getSafeDestination(session: ViewerSession, nextPath: string | null | undefined): string {
  const normalizedNext = normalizeNextPath(nextPath);

  if (!normalizedNext) {
    return getDefaultPathForRole(session.role);
  }

  if (isRoleAllowedForPath(session.role, normalizedNext)) {
    return normalizedNext;
  }

  return getDefaultPathForRole(session.role);
}
