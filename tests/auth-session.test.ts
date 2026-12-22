import { UserRole } from "@prisma/client";
import { SignJWT } from "jose";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  getAuthSecret,
  isRoleAllowedForPath,
  normalizeNextPath,
  signSessionToken,
  verifySessionToken,
} from "@/lib/auth/session";

describe("auth/session helpers", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.unstubAllEnvs();
  });

  it("rejects unsafe redirect targets in normalizeNextPath", () => {
    expect(normalizeNextPath("https://evil.com")).toBeNull();
    expect(normalizeNextPath("//evil.com/path")).toBeNull();
    expect(normalizeNextPath("/\\evil.com")).toBeNull();
    expect(normalizeNextPath("/patient\r\nSet-Cookie: bad=1")).toBeNull();
    expect(normalizeNextPath("")).toBeNull();
    expect(normalizeNextPath(null)).toBeNull();

    expect(normalizeNextPath("/patient?project=abc")).toBe("/patient?project=abc");
    expect(normalizeNextPath("/research")).toBe("/research");
  });

  it("enforces exact route segment matching in isRoleAllowedForPath", () => {
    expect(isRoleAllowedForPath(UserRole.PATIENT, "/patient")).toBe(true);
    expect(isRoleAllowedForPath(UserRole.PATIENT, "/patient/history")).toBe(true);
    expect(isRoleAllowedForPath(UserRole.PATIENT, "/doctor")).toBe(false);
    expect(isRoleAllowedForPath(UserRole.PATIENT, "/research")).toBe(false);

    // Must not falsely treat /patients as /patient
    expect(isRoleAllowedForPath(UserRole.CLINICIAN, "/patients")).toBe(true);
    expect(isRoleAllowedForPath(UserRole.CLINICIAN, "/doctor")).toBe(true);
    expect(isRoleAllowedForPath(UserRole.CLINICIAN, "/patient")).toBe(false);

    expect(isRoleAllowedForPath(UserRole.RESEARCH_ASSISTANT, "/research")).toBe(true);
    expect(isRoleAllowedForPath(UserRole.PROJECT_OWNER, "/research")).toBe(true);
    expect(isRoleAllowedForPath(UserRole.PLATFORM_ADMIN, "/research")).toBe(true);
    expect(isRoleAllowedForPath(UserRole.RESEARCH_ASSISTANT, "/doctor")).toBe(false);
  });

  it("signs and verifies JWT with tokenVersion (ver) claim", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("AUTH_SECRET", "a-secure-test-secret-with-more-than-32-characters!");

    const token = await signSessionToken({ userId: "user-123", tokenVersion: 4, maxAgeSeconds: 300 });
    const verified = await verifySessionToken(token);

    expect(verified).not.toBeNull();
    expect(verified?.sub).toBe("user-123");
    expect(verified?.ver).toBe(4);
  });

  it("rejects JWT missing ver claim or signed with wrong algorithm", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("AUTH_SECRET", "a-secure-test-secret-with-more-than-32-characters!");

    const secret = new TextEncoder().encode(process.env.AUTH_SECRET);
    const missingVer = await new SignJWT({})
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("user-123")
      .setExpirationTime("1h")
      .sign(secret);

    expect(await verifySessionToken(missingVer)).toBeNull();

    const wrongAlg = await new SignJWT({ ver: 1 })
      .setProtectedHeader({ alg: "HS512" })
      .setSubject("user-123")
      .setExpirationTime("1h")
      .sign(secret);

    expect(await verifySessionToken(wrongAlg)).toBeNull();
  });

  it("rejects missing, short, or placeholder AUTH_SECRET in production", () => {
    vi.stubEnv("NODE_ENV", "production");

    vi.stubEnv("AUTH_SECRET", "");
    expect(() => getAuthSecret()).toThrow();

    vi.stubEnv("AUTH_SECRET", "too-short-secret");
    expect(() => getAuthSecret()).toThrow();

    vi.stubEnv("AUTH_SECRET", "replace-with-a-long-random-secret");
    expect(() => getAuthSecret()).toThrow();

    vi.stubEnv("AUTH_SECRET", "x".repeat(40));
    expect(() => getAuthSecret()).not.toThrow();
  });
});
