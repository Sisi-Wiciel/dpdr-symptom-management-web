import { UserRole } from "@prisma/client";
import { JWTPayload, jwtVerify, SignJWT } from "jose";

export const SESSION_COOKIE_NAME = "cds_session";
export const PATIENT_SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days
export const STAFF_SESSION_MAX_AGE_SECONDS = 60 * 60 * 8; // 8 hours

const researchRoles: UserRole[] = [
  UserRole.RESEARCH_ASSISTANT,
  UserRole.PROJECT_OWNER,
  UserRole.PLATFORM_ADMIN,
];

const KNOWN_PLACEHOLDER_SECRETS = new Set([
  "replace-with-a-long-random-secret",
  "local-development-auth-secret",
  "development-auth-secret",
  "secret",
  "changeme",
]);

export type SessionTokenPayload = JWTPayload & {
  sub: string;
  ver: number;
};

export type ViewerSession = {
  sub: string;
  email: string;
  displayName: string;
  role: UserRole;
  tokenVersion: number;
};

const protectedRoutePrefixes = ["/patient", "/doctor", "/research"] as const;

export function getSessionMaxAgeForRole(role: UserRole): number {
  return role === UserRole.PATIENT
    ? PATIENT_SESSION_MAX_AGE_SECONDS
    : STAFF_SESSION_MAX_AGE_SECONDS;
}

export function getAuthSecret(): Uint8Array {
  const isProduction = process.env.NODE_ENV === "production";
  const rawSecret = process.env.AUTH_SECRET?.trim();

  if (isProduction) {
    if (!rawSecret) {
      throw new Error("Missing AUTH_SECRET. Set a strong random AUTH_SECRET before starting in production.");
    }
    if (rawSecret.length < 32) {
      throw new Error("AUTH_SECRET is too short for production. Provide at least 32 random characters.");
    }
    if (KNOWN_PLACEHOLDER_SECRETS.has(rawSecret.toLowerCase())) {
      throw new Error("AUTH_SECRET cannot be a known placeholder value in production.");
    }
    return new TextEncoder().encode(rawSecret);
  }

  return new TextEncoder().encode(rawSecret || "local-development-auth-secret");
}

export function getDefaultPathForRole(role: UserRole): string {
  switch (role) {
    case UserRole.PATIENT:
      return "/patient";
    case UserRole.CLINICIAN:
      return "/doctor";
    case UserRole.RESEARCH_ASSISTANT:
    case UserRole.PROJECT_OWNER:
    case UserRole.PLATFORM_ADMIN:
      return "/research";
    default:
      return "/signin";
  }
}

export function getRoleLabel(role: UserRole): string {
  switch (role) {
    case UserRole.PATIENT:
      return "患者";
    case UserRole.CLINICIAN:
      return "医生";
    case UserRole.RESEARCH_ASSISTANT:
      return "研究助理";
    case UserRole.PROJECT_OWNER:
      return "项目负责人";
    case UserRole.PLATFORM_ADMIN:
      return "平台管理员";
    default:
      return role;
  }
}

export function isResearchRole(role: UserRole): boolean {
  return researchRoles.includes(role);
}

function matchesRoutePrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function isProtectedRoute(pathname: string): boolean {
  return protectedRoutePrefixes.some((prefix) => matchesRoutePrefix(pathname, prefix));
}

export function isRoleAllowedForPath(role: UserRole, pathname: string): boolean {
  const pathOnly = pathname.split("?")[0]?.split("#")[0] ?? pathname;

  if (matchesRoutePrefix(pathOnly, "/patient")) {
    return role === UserRole.PATIENT;
  }

  if (matchesRoutePrefix(pathOnly, "/doctor")) {
    return role === UserRole.CLINICIAN;
  }

  if (matchesRoutePrefix(pathOnly, "/research")) {
    return researchRoles.includes(role);
  }

  return true;
}

export function normalizeNextPath(nextPath: string | null | undefined): string | null {
  if (!nextPath) {
    return null;
  }

  // Reject control characters, backslashes, and protocol-relative URLs
  if (/[\u0000-\u001F\u007F\\]/.test(nextPath)) {
    return null;
  }

  if (!nextPath.startsWith("/") || nextPath.startsWith("//")) {
    return null;
  }

  try {
    const parsed = new URL(nextPath, "http://localhost");
    if (parsed.origin !== "http://localhost") {
      return null;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return null;
  }
}

export async function signSessionToken(payload: {
  userId: string;
  tokenVersion: number;
  maxAgeSeconds?: number;
}): Promise<string> {
  const ttl = payload.maxAgeSeconds ?? PATIENT_SESSION_MAX_AGE_SECONDS;
  return new SignJWT({ ver: payload.tokenVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.userId)
    .setIssuedAt()
    .setExpirationTime(`${ttl}s`)
    .sign(getAuthSecret());
}

export async function verifySessionToken(
  token: string | null | undefined,
): Promise<SessionTokenPayload | null> {
  if (!token) {
    return null;
  }

  try {
    const { payload } = await jwtVerify(token, getAuthSecret(), {
      algorithms: ["HS256"],
    });

    if (typeof payload.sub !== "string" || !Number.isInteger(payload.ver)) {
      return null;
    }

    return payload as SessionTokenPayload;
  } catch {
    return null;
  }
}
