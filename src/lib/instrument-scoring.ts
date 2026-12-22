import type { InstrumentDefinition, InstrumentItem } from "@/lib/instrument-catalog";

export type TriggeredSafetyRule = {
  ruleCode: string;
  severity: "HIGH" | "CRITICAL";
  summary: string;
};

export type InstrumentEvaluationResult = {
  normalizedAnswers: Record<string, number>;
  itemScores: Record<string, number | null>;
  totalScore: number;
  subscaleScores: Record<string, number>;
  safetyTriggers: TriggeredSafetyRule[];
};

export type RawInstrumentInput = Record<string, unknown>;

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function parseStrictInt(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) && Number.isInteger(value) ? value : null;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!/^-?\d+$/.test(trimmed)) {
      return null;
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) && Number.isInteger(parsed) ? parsed : null;
  }
  return null;
}

function validateAndScoreItem(
  item: InstrumentItem,
  rawAnswers: RawInstrumentInput,
): {
  entries: Record<string, number>;
  score: number | null;
  error?: string;
} {
  if (item.responseMode === "slider") {
    const val = parseStrictInt(rawAnswers[item.code]);
    if (val === null || val < item.min || val > item.max) {
      return { entries: {}, score: null, error: `${item.code} 必须为 ${item.min}–${item.max} 的整数` };
    }
    return { entries: { [item.code]: val }, score: val };
  }

  if (item.responseMode === "dual_choice") {
    const freqKey = `${item.code}_freq`;
    const durKey = `${item.code}_dur`;
    const allowedFreq = new Set(item.freqOptions.map((o) => o.value));
    const allowedDur = new Set(item.durOptions.map((o) => o.value));

    const freq = parseStrictInt(rawAnswers[freqKey]);
    if (freq === null || !allowedFreq.has(freq)) {
      return { entries: {}, score: null, error: `${item.code} 频度选项无效` };
    }

    if (freq === 0) {
      return { entries: { [freqKey]: 0, [durKey]: 0 }, score: 0 };
    }

    const dur = parseStrictInt(rawAnswers[durKey]);
    if (dur === null || !allowedDur.has(dur)) {
      return { entries: {}, score: null, error: `${item.code} 持续时间选项无效` };
    }

    return { entries: { [freqKey]: freq, [durKey]: dur }, score: freq + dur };
  }

  // choice
  const allowedValues = new Set(item.options.map((o) => o.value));
  const raw = parseStrictInt(rawAnswers[item.code]);
  if (raw === null || !allowedValues.has(raw)) {
    return { entries: {}, score: null, error: `${item.code} 选项无效` };
  }

  if (item.excludeFromTotalValue !== undefined && raw === item.excludeFromTotalValue) {
    return { entries: { [item.code]: raw }, score: null };
  }

  const effectiveScore = item.reverse ? 5 - raw : raw;
  return { entries: { [item.code]: raw }, score: effectiveScore };
}

export function evaluateInstrumentSubmission(
  definition: InstrumentDefinition,
  rawAnswers: RawInstrumentInput,
): { ok: true; result: InstrumentEvaluationResult } | { ok: false; error: string } {
  const normalizedAnswers: Record<string, number> = {};
  const itemScores: Record<string, number | null> = {};

  for (const section of definition.sections) {
    for (const item of section.items) {
      const outcome = validateAndScoreItem(item, rawAnswers);
      if (outcome.error) {
        return { ok: false, error: outcome.error };
      }
      Object.assign(normalizedAnswers, outcome.entries);
      itemScores[item.code] = outcome.score;
    }
  }

  const validScores = Object.values(itemScores).filter((s): s is number => s !== null);
  const rawSum = validScores.reduce((acc, value) => acc + value, 0);

  let totalScore: number;
  if (definition.scoring === "average") {
    totalScore = validScores.length > 0 ? round1(rawSum / validScores.length) : 0;
  } else if (definition.scoring === "zung_sds") {
    totalScore = Math.round(rawSum * 1.25);
  } else {
    totalScore = round1(rawSum);
  }

  const subscaleScores: Record<string, number> = {};
  if (definition.scoring === "zung_sds") {
    subscaleScores.RAW_SUM = rawSum;
    subscaleScores.STANDARD_SCORE = totalScore;
  }

  for (const subscale of definition.subscales ?? []) {
    const subValues = subscale.itemCodes
      .map((code) => itemScores[code])
      .filter((s): s is number => s !== null && s !== undefined);

    if (subValues.length === 0) {
      subscaleScores[subscale.code] = 0;
      continue;
    }

    const subSum = subValues.reduce((acc, value) => acc + value, 0);
    subscaleScores[subscale.code] =
      subscale.aggregation === "average" ? round1(subSum / subValues.length) : round1(subSum);
  }

  const safetyTriggers: TriggeredSafetyRule[] = [];
  for (const rule of definition.safetyRules ?? []) {
    const rawValue = normalizedAnswers[rule.itemCode];
    if (typeof rawValue !== "number") {
      continue;
    }
    if (rule.operator === "gte" && rawValue >= rule.threshold) {
      safetyTriggers.push({
        ruleCode: rule.ruleCode,
        severity: rule.severity,
        summary: rule.summary,
      });
    }
  }

  return {
    ok: true,
    result: {
      normalizedAnswers,
      itemScores,
      totalScore,
      subscaleScores,
      safetyTriggers,
    },
  };
}
