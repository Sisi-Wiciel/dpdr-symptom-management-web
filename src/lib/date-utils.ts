const SHANGHAI_TIME_ZONE = "Asia/Shanghai";

const shanghaiDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: SHANGHAI_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const STRICT_YMD_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Formats a Date as YYYY-MM-DD in Asia/Shanghai time zone.
 */
export function getShanghaiDateString(date: Date = new Date()): string {
  const parts = shanghaiDateFormatter.formatToParts(date);
  const year = parts.find((part) => part.type === "year")?.value ?? "1970";
  const month = parts.find((part) => part.type === "month")?.value ?? "01";
  const day = parts.find((part) => part.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

/**
 * Strictly parses a YYYY-MM-DD string in Asia/Shanghai (noon local time to avoid DST/edge shifts).
 * Returns null for invalid format or non-existent calendar dates (e.g. 2026-02-30).
 */
export function parseShanghaiDate(ymd: string): Date | null {
  const trimmed = ymd.trim();
  if (!STRICT_YMD_REGEX.test(trimmed)) {
    return null;
  }

  const [yearStr, monthStr, dayStr] = trimmed.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return null;
  }

  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }

  const parsed = new Date(`${trimmed}T12:00:00+08:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Computes integer calendar day difference (laterYmd - earlierYmd).
 */
export function diffCalendarDays(earlierYmd: string, laterYmd: string): number {
  const earlier = parseShanghaiDate(earlierYmd);
  const later = parseShanghaiDate(laterYmd);
  if (!earlier || !later) {
    return NaN;
  }

  const MS_PER_DAY = 24 * 60 * 60 * 1000;
  return Math.round((later.getTime() - earlier.getTime()) / MS_PER_DAY);
}
