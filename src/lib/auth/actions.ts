"use server";

import { redirect } from "next/navigation";

import {
  authenticateWithPassword,
  createViewerSession,
  getSafeDestination,
  revokeViewerSession,
  type AuthFailureReason,
} from "@/lib/auth/server";
import { normalizeNextPath } from "@/lib/auth/session";

function buildSignInFailureUrl(
  error: "missing" | AuthFailureReason,
  nextPath: string | null,
) {
  const params = new URLSearchParams({ error });
  const safeNext = normalizeNextPath(nextPath);

  if (safeNext) {
    params.set("next", safeNext);
  }

  return `/signin?${params.toString()}`;
}

export async function signInAction(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const nextPath = String(formData.get("next") ?? "").trim() || null;

  if (!email || !password || email.length > 254 || password.length > 200) {
    redirect(buildSignInFailureUrl("missing", nextPath));
  }

  const result = await authenticateWithPassword(email, password);

  if (!result.ok) {
    redirect(buildSignInFailureUrl(result.reason, nextPath));
  }

  await createViewerSession(result.user);

  redirect(
    getSafeDestination(
      {
        sub: result.user.id,
        email: result.user.email,
        displayName: result.user.displayName,
        role: result.user.primaryRole,
        tokenVersion: result.user.tokenVersion,
      },
      nextPath,
    ),
  );
}

export async function signOutAction() {
  await revokeViewerSession();
  redirect("/signin");
}
