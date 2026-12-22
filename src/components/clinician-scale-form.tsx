"use client";

import { useState } from "react";

import { submitClinicianScaleAction } from "@/app/(workspace)/doctor/actions";
import type { InstrumentDefinition } from "@/lib/instrument-catalog";

type ClinicianScaleFormProps = {
  projectId: string;
  instrument: InstrumentDefinition;
  instrumentVersionId: string;
  patients: Array<{ userId: string; subjectCode: string }>;
  entryDateDefault: string;
};

export function ClinicianScaleForm({
  projectId,
  instrument,
  instrumentVersionId,
  patients,
  entryDateDefault,
}: ClinicianScaleFormProps) {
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
        </div>
        <button
          type="button"
          disabled={patients.length === 0}
          onClick={() => setOpen((v) => !v)}
          className={open ? "pill pill-secondary shrink-0" : "pill pill-primary shrink-0 disabled:opacity-45"}
        >
          {patients.length === 0 ? "暂无入组受试者" : open ? "收起评分表" : "开始他评"}
        </button>
      </div>

      {open ? (
        <form action={submitClinicianScaleAction} className="mt-6 space-y-4 border-t border-[var(--line)] pt-6">
          <input type="hidden" name="projectId" value={projectId} />
          <input type="hidden" name="instrumentCode" value={instrument.code} />
          <input type="hidden" name="instrumentVersionId" value={instrumentVersionId} />

          <div className="grid gap-4 md:grid-cols-3">
            <label className="block space-y-1.5 text-sm">
              <span className="font-semibold text-[var(--ink)]">受试者编码</span>
              <select
                name="patientId"
                required
                className="w-full rounded-[14px] border border-[var(--line)] bg-white px-3 py-2.5 text-sm outline-none"
              >
                {patients.map((p) => (
                  <option key={p.userId} value={p.userId}>
                    {p.subjectCode}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5 text-sm">
              <span className="font-semibold text-[var(--ink)]">评定日期</span>
              <input
                type="date"
                name="entryDate"
                required
                max={entryDateDefault}
                defaultValue={entryDateDefault}
                className="w-full rounded-[14px] border border-[var(--line)] bg-white px-3 py-2.5 text-sm outline-none"
              />
            </label>

            <label className="block space-y-1.5 text-sm">
              <span className="font-semibold text-[var(--ink)]">访视节点</span>
              <select
                name="visitCode"
                defaultValue="BASELINE"
                className="w-full rounded-[14px] border border-[var(--line)] bg-white px-3 py-2.5 text-sm outline-none"
              >
                <option value="BASELINE">基线 (BASELINE)</option>
                <option value="W2">第 2 周 (W2)</option>
                <option value="W4">第 4 周 (W4)</option>
                <option value="W8">第 8 周 (W8)</option>
                <option value="W12">第 12 周 (W12)</option>
              </select>
            </label>
          </div>

          <div className="space-y-3">
            {instrument.sections.flatMap((section) =>
              section.items.map((item, idx) => (
                <div key={item.code} className="rounded-[18px] border border-[var(--line)] bg-white px-4 py-3.5">
                  <p className="text-sm font-medium text-[var(--ink)]">
                    <span className="mr-2 text-[var(--accent-warm)]">{idx + 1}.</span>
                    {item.prompt}
                  </p>
                  {item.responseMode === "choice" ? (
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {item.options.map((opt) => (
                        <label
                          key={opt.value}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--line)] bg-white px-3 py-1 text-xs text-[var(--ink)] hover:bg-[var(--accent-soft)]/40"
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
              )),
            )}
          </div>

          <button type="submit" className="pill pill-primary w-full justify-center">
            保存 {instrument.title} 他评结果
          </button>
        </form>
      ) : null}
    </div>
  );
}
