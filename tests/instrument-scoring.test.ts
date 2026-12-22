import { describe, expect, it } from "vitest";

import {
  cds29InstrumentDefinition,
  dailyInstrumentDefinition,
  desIIInstrumentDefinition,
  hamaInstrumentDefinition,
  hamdInstrumentDefinition,
  sdsInstrumentDefinition,
  ZUNG_SDS_REVERSE_ITEMS,
} from "@/lib/instrument-catalog";
import { evaluateInstrumentSubmission } from "@/lib/instrument-scoring";

describe("instrument definitions and scoring engine", () => {
  it("fixes CDS-S item 14 duplicate wording and keeps all 22 prompts unique", () => {
    const items = dailyInstrumentDefinition.sections.flatMap((s) => s.items);
    expect(items).toHaveLength(22);
    const prompts = items.map((i) => i.prompt.trim());
    expect(new Set(prompts).size).toBe(22);
    expect(items.find((i) => i.code === "cds_s_14")?.prompt).toContain("变小");
  });

  it("rejects out-of-range, decimal, or missing CDS-S answers", () => {
    const base: Record<string, unknown> = {};
    for (let i = 1; i <= 22; i += 1) {
      base[`cds_s_${String(i).padStart(2, "0")}`] = 50;
    }

    const ok = evaluateInstrumentSubmission(dailyInstrumentDefinition, base);
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.result.totalScore).toBe(50);
    }

    expect(evaluateInstrumentSubmission(dailyInstrumentDefinition, { ...base, cds_s_01: 101 }).ok).toBe(false);
    expect(evaluateInstrumentSubmission(dailyInstrumentDefinition, { ...base, cds_s_01: -1 }).ok).toBe(false);
    expect(evaluateInstrumentSubmission(dailyInstrumentDefinition, { ...base, cds_s_01: "NaN" }).ok).toBe(false);
    expect(evaluateInstrumentSubmission(dailyInstrumentDefinition, { ...base, cds_s_01: 12.5 }).ok).toBe(false);
    expect(evaluateInstrumentSubmission(dailyInstrumentDefinition, { ...base, cds_s_01: "" }).ok).toBe(false);
  });

  it("scores CDS-29 dual dimensions with freq=0 => 0 and computes 4 subscales", () => {
    const answers: Record<string, unknown> = {};
    for (let i = 1; i <= 29; i += 1) {
      const code = `cds_${String(i).padStart(2, "0")}`;
      answers[`${code}_freq`] = 0;
      answers[`${code}_dur`] = 6; // ignored when freq=0
    }
    // Set item 1 (AfS): freq=3, dur=4 => 7
    answers.cds_01_freq = 3;
    answers.cds_01_dur = 4;
    // Set item 3 (ABE): freq=2, dur=3 => 5
    answers.cds_03_freq = 2;
    answers.cds_03_dur = 3;
    // Set item 4 (EN): freq=4, dur=6 => 10
    answers.cds_04_freq = 4;
    answers.cds_04_dur = 6;

    const evaluated = evaluateInstrumentSubmission(cds29InstrumentDefinition, answers);
    expect(evaluated.ok).toBe(true);
    if (evaluated.ok) {
      expect(evaluated.result.totalScore).toBe(22);
      expect(evaluated.result.normalizedAnswers.cds_02_dur).toBe(0);
      expect(evaluated.result.subscaleScores.AFS).toBe(7);
      expect(evaluated.result.subscaleScores.ABE).toBe(5);
      expect(evaluated.result.subscaleScores.EN).toBe(10);
      expect(evaluated.result.subscaleScores.ASR).toBe(0);
    }
  });

  it("scores DES-II mean and empirical subscales accurately", () => {
    const answers: Record<string, unknown> = {};
    for (let i = 1; i <= 28; i += 1) {
      answers[`des_${String(i).padStart(2, "0")}`] = 0;
    }
    // Set DPDR items (7,11,12,13,27,28) to 50
    for (const n of [7, 11, 12, 13, 27, 28]) {
      answers[`des_${String(n).padStart(2, "0")}`] = 50;
    }
    const evaluated = evaluateInstrumentSubmission(desIIInstrumentDefinition, answers);
    expect(evaluated.ok).toBe(true);
    if (evaluated.ok) {
      expect(evaluated.result.subscaleScores.DPDR).toBe(50);
      expect(evaluated.result.subscaleScores.AMNESIA).toBe(0);
      expect(evaluated.result.totalScore).toBe(10.7); // (6 * 50) / 28 = 10.714...
    }
  });

  it("applies exact international Zung SDS reverse items and triggers item 19 suicide alert", () => {
    expect(Array.from(ZUNG_SDS_REVERSE_ITEMS).sort((a, b) => a - b)).toEqual([
      2, 5, 6, 11, 12, 14, 16, 17, 18, 20,
    ]);

    // Healthy profile: all forward items = 1, all reverse items = 4 => effective sum = 20 => standard = 25
    const healthy: Record<string, unknown> = {};
    for (let i = 1; i <= 20; i += 1) {
      healthy[`sds_${String(i).padStart(2, "0")}`] = ZUNG_SDS_REVERSE_ITEMS.has(i) ? 4 : 1;
    }
    const resHealthy = evaluateInstrumentSubmission(sdsInstrumentDefinition, healthy);
    expect(resHealthy.ok).toBe(true);
    if (resHealthy.ok) {
      expect(resHealthy.result.subscaleScores.RAW_SUM).toBe(20);
      expect(resHealthy.result.totalScore).toBe(25);
      expect(resHealthy.result.safetyTriggers).toHaveLength(0);
    }

    // Severe profile with item 19 = 3 (forward-scored => contributes 3, triggers CRITICAL alert)
    const crisis = { ...healthy, sds_19: 3 };
    const resCrisis = evaluateInstrumentSubmission(sdsInstrumentDefinition, crisis);
    expect(resCrisis.ok).toBe(true);
    if (resCrisis.ok) {
      expect(resCrisis.result.subscaleScores.RAW_SUM).toBe(22);
      expect(resCrisis.result.totalScore).toBe(Math.round(22 * 1.25));
      expect(resCrisis.result.safetyTriggers).toHaveLength(1);
      expect(resCrisis.result.safetyTriggers[0].ruleCode).toBe("SDS_SUICIDE_ITEM_19");
      expect(resCrisis.result.safetyTriggers[0].severity).toBe("CRITICAL");
    }
  });

  it("scores HAMA-14 psychic and somatic subscales", () => {
    const answers: Record<string, unknown> = {};
    for (let i = 1; i <= 14; i += 1) {
      answers[`hama_${String(i).padStart(2, "0")}`] = i <= 6 || i === 14 ? 2 : 1;
    }
    const evaluated = evaluateInstrumentSubmission(hamaInstrumentDefinition, answers);
    expect(evaluated.ok).toBe(true);
    if (evaluated.ok) {
      expect(evaluated.result.subscaleScores.PSYCHIC).toBe(14);
      expect(evaluated.result.subscaleScores.SOMATIC).toBe(7);
      expect(evaluated.result.totalScore).toBe(21);
    }
  });

  it("excludes HAMD-24 item 14 = -1 from total score and triggers suicide alert on item 3 >= 2", () => {
    const answers: Record<string, unknown> = {};
    for (let i = 1; i <= 24; i += 1) {
      answers[`hamd_${String(i).padStart(2, "0")}`] = 0;
    }
    answers.hamd_01 = 2;
    answers.hamd_03 = 2;
    answers.hamd_14 = -1; // N/A - excluded from total

    const evaluated = evaluateInstrumentSubmission(hamdInstrumentDefinition, answers);
    expect(evaluated.ok).toBe(true);
    if (evaluated.ok) {
      expect(evaluated.result.totalScore).toBe(4);
      expect(evaluated.result.itemScores.hamd_14).toBeNull();
      expect(evaluated.result.safetyTriggers).toHaveLength(1);
      expect(evaluated.result.safetyTriggers[0].ruleCode).toBe("HAMD_SUICIDE_ITEM_3");
    }
  });
});
