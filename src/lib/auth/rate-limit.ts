import "server-only";

import { headers } from "next/headers";

type BucketEntry = {
  timestamps: number[];
};

const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_ATTEMPTS_PER_WINDOW = 15;
const MAX_TRACKED_KEYS = 5000;

const globalForRateLimit = globalThis as typeof globalThis & {
  __dpdrSignInRateBuckets?: Map<string, BucketEntry>;
};

const buckets = globalForRateLimit.__dpdrSignInRateBuckets ?? new Map<string, BucketEntry>();
globalForRateLimit.__dpdrSignInRateBuckets = buckets;

function pruneExpired(now: number) {
  const cutoff = now - WINDOW_MS;
  for (const [key, entry] of buckets.entries()) {
    entry.timestamps = entry.timestamps.filter((ts) => ts > cutoff);
    if (entry.timestamps.length === 0) {
      buckets.delete(key);
    }
  }

  if (buckets.size > MAX_TRACKED_KEYS) {
    const overflow = buckets.size - MAX_TRACKED_KEYS;
    let removed = 0;
    for (const key of buckets.keys()) {
      buckets.delete(key);
      removed += 1;
      if (removed >= overflow) break;
    }
  }
}

export function checkSignInRateLimit(ipAddress: string): { allowed: boolean; remaining: number } {
  const key = ipAddress || "unknown";
  const now = Date.now();
  pruneExpired(now);

  const cutoff = now - WINDOW_MS;
  const current = buckets.get(key)?.timestamps.filter((ts) => ts > cutoff) ?? [];

  if (current.length >= MAX_ATTEMPTS_PER_WINDOW) {
    buckets.set(key, { timestamps: current });
    return { allowed: false, remaining: 0 };
  }

  current.push(now);
  buckets.set(key, { timestamps: current });
  return { allowed: true, remaining: MAX_ATTEMPTS_PER_WINDOW - current.length };
}

export function resetSignInRateLimit(ipAddress: string) {
  if (ipAddress) {
    buckets.delete(ipAddress);
  }
}

export type RequestAuditMeta = {
  ipAddress: string | null;
  userAgent: string | null;
};

export async function getRequestAuditMeta(): Promise<RequestAuditMeta> {
  try {
    const headerStore = await headers();
    const forwardedFor = headerStore.get("x-forwarded-for");
    const realIp = headerStore.get("x-real-ip");
    const rawIp = forwardedFor?.split(",")[0]?.trim() || realIp?.trim() || null;
    const rawUa = headerStore.get("user-agent")?.trim() || null;

    return {
      ipAddress: rawIp ? rawIp.slice(0, 64) : null,
      userAgent: rawUa ? rawUa.slice(0, 255) : null,
    };
  } catch {
    return { ipAddress: null, userAgent: null };
  }
}
