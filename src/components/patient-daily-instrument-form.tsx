"use client";

import { memo, useCallback, useMemo, useState } from "react";

import { submitDailyResponseAction } from "@/app/(workspace)/patient/actions";
import { SubmitButton } from "@/components/submit-button";
import {
  getInstrumentItemCount,
  PRESET_TRIGGER_TAGS,
  type InstrumentDefinition,
  type InstrumentSliderItem,
} from "@/lib/instrument-catalog";

type SliderItemRowProps = {
  item: InstrumentSliderItem;
  index: number;
  value: number | null;
  onChangeValue: (code: string, value: number) => void;
};

const SliderItemRow = memo(function SliderItemRow({
  item,
  index,
  value,
  onChangeValue,
}: SliderItemRowProps) {
  const isAnswered = value !== null;

  return (
    <div
      className={`rounded-[22px] border px-4 py-4 transition md:px-5 ${
        isAnswered
          ? "border-[rgba(11,125,118,0.28)] bg-white"
          : "border-[var(--line)] bg-white/90"
      }`}
    >
      <div className="flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--accent-warm)]">
            Q{index + 1} · {item.code}
          </p>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--ink)]">{item.prompt}</p>
        </div>
        <span
          className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${
            isAnswered
              ? "bg-[var(--accent-soft)] text-[var(--accent-ink)]"
              : "border border-[var(--line)] bg-[var(--background)] text-[var(--muted)]"
          }`}
        >
          {isAnswered ? `${value}` : "未作答"}
        </span>
      </div>

      <div className="mt-4">
        <div className="flex items-center justify-between gap-4 text-xs text-[var(--muted)]">
          <span>{item.labels[0]}</span>
          <span>{item.labels[1]}</span>
        </div>
        <input
          className="mt-3 w-full accent-[var(--accent-warm)]"
          type="range"
          min={item.min}
          max={item.max}
          step={item.step}
          value={value ?? 0}
          onChange={(event) => onChangeValue(item.code, Number(event.target.value))}
        />
        <input type="hidden" name={item.code} value={value ?? ""} />
        <div className="mt-2 flex items-center justify-between gap-2 text-xs text-[var(--muted)]">
          <button
            type="button"
            onClick={() => onChangeValue(item.code, 0)}
            className="rounded-full border border-[var(--line)] bg-white px-2.5 py-1 hover:text-[var(--ink)]"
          >
            确认设为 0%（无）
          </button>
          <span>{isAnswered ? `已选 ${value}%` : "请拖动滑杆或点击“确认设为 0%”"}</span>
        </div>
      </div>
    </div>
  );
});

type PatientDailyInstrumentFormProps = {
  projectId: string;
  instrument: InstrumentDefinition;
  instrumentVersionId: string;
  previousAnswers: Record<string, number> | null;
  entryDateDefault: string;
  minEntryDate: string;
  hideScorePreview: boolean;
  allowSingleFormalPerDay: boolean;
};

export function PatientDailyInstrumentForm({
  projectId,
  instrument,
  instrumentVersionId,
  previousAnswers,
  entryDateDefault,
  minEntryDate,
  hideScorePreview,
  allowSingleFormalPerDay,
}: PatientDailyInstrumentFormProps) {
  // Initialize all items as unanswered (null) to prevent accidental all-zero submissions
  const [answers, setAnswers] = useState<Record<string, number | null>>(() =>
    Object.fromEntries(
      instrument.sections.flatMap((section) => section.items.map((item) => [item.code, null])),
    ),
  );
  const [reusesPreviousAnswers, setReusesPreviousAnswers] = useState(false);
  const [status, setStatus] = useState<"FORMAL" | "SUPPLEMENTARY">("FORMAL");
  const [selectedTriggers, setSelectedTriggers] = useState<string[]>([]);
  const [episodeDurationMinutes, setEpisodeDurationMinutes] = useState("");
  const [confirmMedicationsUnchanged, setConfirmMedicationsUnchanged] = useState(false);

  const handleSliderChange = useCallback((code: string, value: number) => {
    setAnswers((current) => {
      if (current[code] === value) {
        return current;
      }
      return { ...current, [code]: value };
    });
  }, []);

  const itemCount = useMemo(() => getInstrumentItemCount(instrument), [instrument]);
  const { answeredCount, averageScore, allAnswered } = useMemo(() => {
    const vals = Object.values(answers).filter((v): v is number => v !== null);
    const done = vals.length === itemCount;
    return {
      answeredCount: vals.length,
      allAnswered: done,
      averageScore: done ? Number((vals.reduce((sum, v) => sum + v, 0) / itemCount).toFixed(1)) : null,
    };
  }, [answers, itemCount]);

  function toggleTrigger(tag: string) {
    setSelectedTriggers((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag],
    );
  }

  return (
    <article className="surface-card rounded-[32px] p-6 md:p-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <span className="eyebrow">Daily submission</span>
          <h3 className="mt-4 text-2xl font-semibold text-[var(--ink)]">{instrument.title}</h3>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--muted)]">{instrument.summary}</p>
        </div>
        <div className="rounded-[24px] border border-[var(--line)] bg-white/70 px-5 py-4 text-right">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
            作答进度
          </p>
          <p className="display-heading mt-2 text-3xl font-semibold text-[var(--ink)]">
            {answeredCount} / {itemCount}
          </p>
          {!hideScorePreview ? (
            <p className="mt-1 text-xs text-[var(--muted)]">
              {averageScore !== null ? `当前平均分 ${averageScore}` : "请完成全部滑杆或导入上次答案"}
            </p>
          ) : (
            <p className="mt-1 text-xs text-[var(--muted)]">当前课题启用低刺激盲态模式，提交后不展示分值</p>
          )}
        </div>
      </div>

      <form action={submitDailyResponseAction} className="mt-8 space-y-6">
        <input type="hidden" name="projectId" value={projectId} />
        <input type="hidden" name="instrumentVersionId" value={instrumentVersionId} />
        <input type="hidden" name="reusesPreviousAnswers" value={String(reusesPreviousAnswers)} />
        <input type="hidden" name="status" value={status} />
        <input type="hidden" name="triggerTagsJson" value={JSON.stringify(selectedTriggers)} />
        <input
          type="hidden"
          name="confirmMedicationsUnchanged"
          value={String(confirmMedicationsUnchanged)}
        />

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto]">
          <div className="grid gap-4 md:grid-cols-2">
            <label className="block space-y-3 rounded-[24px] border border-[var(--line)] bg-white/70 px-5 py-5">
              <span className="text-sm font-semibold text-[var(--ink)]">记录日期（北京时间）</span>
              <input
                name="entryDate"
                type="date"
                required
                min={minEntryDate}
                max={entryDateDefault}
                defaultValue={entryDateDefault}
                className="w-full rounded-[18px] border border-[var(--line)] bg-white px-4 py-3 text-sm text-[var(--ink)] outline-none"
              />
              <span className="block text-xs text-[var(--muted)]">早于今日将由系统自动标记为补录</span>
            </label>

            <div className="rounded-[24px] border border-[var(--line)] bg-white/70 px-5 py-5">
              <p className="text-sm font-semibold text-[var(--ink)]">提交类型</p>
              <div className="mt-3 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setStatus("FORMAL")}
                  className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                    status === "FORMAL"
                      ? "bg-[var(--ink)] text-white"
                      : "border border-[var(--line)] bg-white text-[var(--muted)]"
                  }`}
                >
                  正式记录
                </button>
                <button
                  type="button"
                  onClick={() => setStatus("SUPPLEMENTARY")}
                  className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                    status === "SUPPLEMENTARY"
                      ? "bg-[var(--ink)] text-white"
                      : "border border-[var(--line)] bg-white text-[var(--muted)]"
                  }`}
                >
                  发作补充记录
                </button>
              </div>
              {allowSingleFormalPerDay ? (
                <p className="mt-2 text-xs text-[var(--muted)]">同一天若已有正式记录，后续提交将自动归为补充记录。</p>
              ) : null}
            </div>
          </div>

          {previousAnswers ? (
            <div className="flex items-start">
              <button
                type="button"
                onClick={() => {
                  const next: Record<string, number | null> = {};
                  for (const section of instrument.sections) {
                    for (const item of section.items) {
                      const prevVal = previousAnswers[item.code];
                      next[item.code] =
                        typeof prevVal === "number" && Number.isFinite(prevVal) ? prevVal : null;
                    }
                  }
                  setAnswers(next);
                  setReusesPreviousAnswers(true);
                }}
                className="rounded-[22px] border border-[var(--line)] bg-white px-5 py-4 text-sm font-semibold text-[var(--ink)] transition hover:bg-white/80"
              >
                导入上一份答案
              </button>
            </div>
          ) : null}
        </div>

        <div className="rounded-[24px] border border-[var(--line)] bg-white/70 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-[var(--ink)]">
              本次可能相关的诱因标签（选填，便于后续发作分析）
            </p>
            <label className="flex items-center gap-2 text-xs text-[var(--muted)]">
              <span>持续时长(分钟)</span>
              <input
                type="number"
                name="episodeDurationMinutes"
                min={0}
                max={1440}
                value={episodeDurationMinutes}
                onChange={(event) => setEpisodeDurationMinutes(event.target.value)}
                placeholder="如 30"
                className="w-24 rounded-[12px] border border-[var(--line)] bg-white px-3 py-1.5 text-sm text-[var(--ink)] outline-none"
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            {PRESET_TRIGGER_TAGS.map((tag) => {
              const active = selectedTriggers.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleTrigger(tag)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                      : "border-[var(--line)] bg-white text-[var(--muted)]"
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-4">
          {instrument.sections.map((section) => (
            <section
              key={section.id}
              className="rounded-[28px] border border-[var(--line)] bg-white/70 p-4 md:p-6"
            >
              <h4 className="text-base font-semibold text-[var(--ink)]">{section.title}</h4>
              <div className="mt-4 space-y-4">
                {section.items.map((item, index) => {
                  if (item.responseMode !== "slider") return null;
                  return (
                    <SliderItemRow
                      key={item.code}
                      item={item}
                      index={index}
                      value={answers[item.code] ?? null}
                      onChangeValue={handleSliderChange}
                    />
                  );
                })}
              </div>
            </section>
          ))}
        </div>

        <label className="flex cursor-pointer items-center gap-3 rounded-[22px] border border-[var(--line)] bg-white/70 px-5 py-4 text-sm text-[var(--ink)]">
          <input
            type="checkbox"
            checked={confirmMedicationsUnchanged}
            onChange={(event) => setConfirmMedicationsUnchanged(event.target.checked)}
            className="h-4 w-4 accent-[var(--accent)]"
          />
          确认我当前的用药/治疗方案与已录入记录相比没有变化
        </label>

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[28px] border border-[var(--line)] bg-white/70 px-5 py-5">
          <p className="max-w-2xl text-sm leading-6 text-[var(--muted)]">
            {allAnswered
              ? "全部 22 题已完成，提交后将生成不可篡改的修订版本与审计记录。"
              : `还有 ${itemCount - answeredCount} 题待作答（防止误触提交全 0 分脏数据）。`}
          </p>
          <SubmitButton pendingText="保存中..." disabled={!allAnswered}>
            保存今日 CDS-S
          </SubmitButton>
        </div>
      </form>
    </article>
  );
}
