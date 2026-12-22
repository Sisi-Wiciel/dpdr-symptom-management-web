import { describe, expect, it } from "vitest";

import { buildCsvDocument, escapeCsvCell } from "@/lib/csv-export";
import { diffCalendarDays, getShanghaiDateString, parseShanghaiDate } from "@/lib/date-utils";
import {
  enrollPatientSchema,
  treatmentSubmitSchema,
  validateEntryDateWithinWindow,
} from "@/lib/validation/schemas";

describe("date utilities, Zod validation, and CSV export escaping", () => {
  it("formats dates in Asia/Shanghai rather than UTC", () => {
    // 2026-12-22T20:00:00Z is 2026-12-23 04:00 in Asia/Shanghai
    const utcEvening = new Date("2026-12-22T20:00:00Z");
    expect(getShanghaiDateString(utcEvening)).toBe("2026-12-23");
    expect(parseShanghaiDate("2026-02-30")).toBeNull();
    expect(diffCalendarDays("2026-12-20", "2026-12-23")).toBe(3);
  });

  it("enforces future date rejection and backfill window", () => {
    const today = getShanghaiDateString();
    const todayCheck = validateEntryDateWithinWindow(today, 7);
    expect(todayCheck.ok).toBe(true);
    if (todayCheck.ok) {
      expect(todayCheck.isBackfilled).toBe(false);
    }

    const futureCheck = validateEntryDateWithinWindow("2099-01-01", 7);
    expect(futureCheck.ok).toBe(false);
    if (!futureCheck.ok) {
      expect(futureCheck.error).toBe("future-date");
    }

    const tooOldCheck = validateEntryDateWithinWindow("2020-01-01", 7);
    expect(tooOldCheck.ok).toBe(false);
    if (!tooOldCheck.ok) {
      expect(tooOldCheck.error).toBe("backfill-window-exceeded");
    }
  });

  it("rejects oversized treatment notes and weak subject codes", () => {
    const badTreatment = treatmentSubmitSchema.safeParse({
      projectId: "proj-1",
      medicationName: "舍曲林",
      singleDose: "50 mg",
      instructions: "qd",
      notes: "x".repeat(1001),
    });
    expect(badTreatment.success).toBe(false);

    const badSubject = enrollPatientSchema.safeParse({
      projectId: "proj-1",
      email: "a@b.com",
      displayName: "测试",
      subjectCode: "dpdr invalid!",
    });
    expect(badSubject.success).toBe(false);
  });

  it("neutralizes CSV formula injection payloads and preserves UTF-8 BOM", () => {
    expect(escapeCsvCell("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(escapeCsvCell("+1+1")).toBe("'+1+1");
    expect(escapeCsvCell("-2+3")).toBe("'-2+3");
    expect(escapeCsvCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(escapeCsvCell('含有"引号",和逗号')).toBe('"含有""引号"",和逗号"');

    const csv = buildCsvDocument(["code", "note"], [["DPDR-001", "=1+1"]]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("DPDR-001,'=1+1");
  });
});
