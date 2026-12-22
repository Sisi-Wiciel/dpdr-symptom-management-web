"use client";

import { useState } from "react";

import { submitScaleResponseAction } from "@/app/(workspace)/patient/actions";
import type { InstrumentDefinition } from "@/lib/instrument-catalog";

type PatientScaleFormProps = {
  projectId: string;
  instrument: InstrumentDefinition;
  instrumentVersionId: string;
  entryDateDefault: string;
  lastSubmissionLabel?: string | null;
};

export function PatientScaleForm({
  projectId,
  instrument,
  instrumentVersionId,
  entryDateDefault,
  lastSubmissionLabel,
}: PatientScaleFormProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className="rounded-[24px] border border-[var(--line)] bg-white/70 p-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--accent-warm)]">
            {instrument.code} · {instrument.versionLabel}
          </p>
          <p className="mt-1 text-base font-semibold text-[var(--ink)]">{instrument.title}</p>
          <p className="mt-1 text-sm leading-6 text-[var(--muted)]">{instrument.summary}</p>
          {lastSubmissionLabel ? (
            <p className="mt-2 text-xs font-medium text-[var(--accent-ink)]">{lastSubmissionLabel}</p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className={open ? "pill pill-secondary shrink-0" : "pill pill-primary shrink-0"}
        >
          {open ? "收起问卷" : "开始填写"}
        </button>
      </div>

      {open ? (
        <form action={submitScaleResponseAction} className="mt-6 space-y-5 border-t border-[var(--line)] pt-6">
          <input type="hidden" name="projectId" value={projectId} />
          <input type="hidden" name="instrumentCode" value={instrument.code} />
          <input type="hidden" name="instrumentVersionId" value={instrumentVersionId} />

          {instrument.instructions ? (
            <p className="rounded-[18px] bg-[var(--accent-soft)]/50 px-4 py-3 text-sm leading-6 text-[var(--accent-ink)]">
              {instrument.instructions}
            </p>
          ) : null}

          <div className="grid gap-4 md:grid-cols-2">
            <label className="block space-y-2 text-sm">
              <span className="font-semibold text-[var(--ink)]">评估日期</span>
              <input
                type="date"
                name="entryDate"
                required
                defaultValue={entryDateDefault}
                max={entryDateDefault}
                className="w-full rounded-[14px] border border-[var(--line)] bg-white px-3 py-2.5 text-sm outline-none"
              />
            </label>
            <label className="block space-y-2 text-sm">
              <span className="font-semibold text-[var(--ink)]">对应访视节点（选填）</span>
              <select
                name="visitCode"
                defaultValue=""
                className="w-full rounded-[14px] border border-[var(--line)] bg-white px-3 py-2.5 text-sm outline-none"
              >
                <option value="">不指定 / 日常阶段复测</option>
                <option value="BASELINE">基线 (BASELINE)</option>
                <option value="W2">第 2 周 (W2)</option>
                <option value="W4">第 4 周 (W4)</option>
                <option value="W8">第 8 周 (W8)</option>
                <option value="W12">第 12 周 (W12)</option>
              </select>
            </label>
          </div>

          <div className="space-y-4">
            {instrument.sections.map((section) => (
              <div key={section.id} className="space-y-3">
                <h4 className="text-sm font-semibold text-[var(--ink)]">{section.title}</h4>
                {section.items.map((item, idx) => (
                  <div
                    key={item.code}
                    className="rounded-[18px] border border-[var(--line)] bg-white px-4 py-4"
                  >
                    <p className="text-sm leading-6 text-[var(--ink)]">
                      <span className="mr-2 font-semibold text-[var(--accent-warm)]">{idx + 1}.</span>
                      {item.prompt}
                    </p>

                    {item.responseMode === "dual_choice" ? (
                      <div className="mt-3 grid gap-3 md:grid-cols-2">
                        <label className="block space-y-1 text-xs text-[var(--muted)]">
                          <span>频度（必填）</span>
                          <select
                            name={`${item.code}_freq`}
                            required
                            defaultValue=""
                            className="w-full rounded-[12px] border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--ink)] outline-none"
                          >
                            <option value="" disabled>
                              请选择频度
                            </option>
                            {item.freqOptions.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="block space-y-1 text-xs text-[var(--muted)]">
                          <span>持续时间（频度为 0 时可不选）</span>
                          <select
                            name={`${item.code}_dur`}
                            defaultValue="0"
                            className="w-full rounded-[12px] border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--ink)] outline-none"
                          >
                            <option value="0">不适用（频度为从不）</option>
                            {item.durOptions.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                    ) : item.responseMode === "choice" ? (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {item.options.map((opt) => (
                          <label
                            key={opt.value}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--line)] bg-white px-3 py-1.5 text-xs text-[var(--ink)] hover:bg-[var(--accent-soft)]/40"
                          >
                            <input
                              type="radio"
                              name={item.code}
                              value={opt.value}
                              required
                              className="accent-[var(--accent)]"
                            />
                            {opt.label}
                          </label>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            ))}
          </div>

          <button type="submit" className="pill pill-primary w-full justify-center">
            提交 {instrument.title}
          </button>
        </form>
      ) : null}
    </div>
  );
}
