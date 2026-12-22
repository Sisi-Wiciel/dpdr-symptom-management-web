"use client";

import { useState } from "react";

import { submitTreatmentRecordAction } from "@/app/(workspace)/patient/actions";
import { SubmitButton } from "@/components/submit-button";
import { PRESET_ADVERSE_EFFECTS } from "@/lib/instrument-catalog";

type PatientTreatmentFormProps = {
  projectId: string;
};

export function PatientTreatmentForm({ projectId }: PatientTreatmentFormProps) {
  const [selectedEffects, setSelectedEffects] = useState<string[]>(["无不良反应"]);

  function toggleEffect(effect: string) {
    if (effect === "无不良反应") {
      setSelectedEffects(["无不良反应"]);
      return;
    }
    setSelectedEffects((prev) => {
      const withoutNone = prev.filter((item) => item !== "无不良反应");
      if (withoutNone.includes(effect)) {
        const next = withoutNone.filter((item) => item !== effect);
        return next.length > 0 ? next : ["无不良反应"];
      }
      return [...withoutNone, effect];
    });
  }

  return (
    <form action={submitTreatmentRecordAction} className="mt-6 space-y-4">
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="presetAdverseEffectsJson" value={JSON.stringify(selectedEffects)} />

      <div className="grid gap-4 md:grid-cols-2">
        <label className="block space-y-1.5 text-sm">
          <span className="font-semibold text-[var(--ink)]">干预类型</span>
          <select
            name="modality"
            defaultValue="MEDICATION"
            className="w-full rounded-[18px] border border-[var(--line)] bg-white px-4 py-3 text-sm outline-none"
          >
            <option value="MEDICATION">药物治疗</option>
            <option value="PHYSICAL_THERAPY">物理治疗（rTMS / tDCS 等）</option>
            <option value="PSYCHOTHERAPY">心理治疗（CBT 等）</option>
            <option value="SELF_COPING">自我应对措施</option>
          </select>
        </label>

        <label className="block space-y-1.5 text-sm">
          <span className="font-semibold text-[var(--ink)]">不良反应严重度</span>
          <select
            name="adverseEventSeverity"
            defaultValue="NONE"
            className="w-full rounded-[18px] border border-[var(--line)] bg-white px-4 py-3 text-sm outline-none"
          >
            <option value="NONE">无</option>
            <option value="MILD">轻度（可耐受）</option>
            <option value="MODERATE">中度（需关注）</option>
            <option value="SEVERE">重度（明显影响生活）</option>
            <option value="SAE">严重不良事件 (SAE - 立即通知医生)</option>
          </select>
        </label>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <input
          name="medicationName"
          required
          maxLength={100}
          placeholder="药物/干预名称，如盐酸舍曲林"
          className="rounded-[18px] border border-[var(--line)] bg-white px-4 py-3.5 text-sm outline-none placeholder:text-[var(--muted)]"
        />
        <input
          name="singleDose"
          required
          maxLength={60}
          placeholder="单次剂量/参数，如 50 mg"
          className="rounded-[18px] border border-[var(--line)] bg-white px-4 py-3.5 text-sm outline-none placeholder:text-[var(--muted)]"
        />
      </div>

      <input
        name="instructions"
        required
        maxLength={200}
        placeholder="频次与用法，如 qd 早餐后 / 每周 3 次"
        className="w-full rounded-[18px] border border-[var(--line)] bg-white px-4 py-3.5 text-sm outline-none placeholder:text-[var(--muted)]"
      />

      <div className="space-y-2">
        <p className="text-xs font-semibold text-[var(--ink)]">常见不良反应（可多选，默认为“无不良反应”）</p>
        <div className="flex flex-wrap gap-2">
          {PRESET_ADVERSE_EFFECTS.map((effect) => {
            const active = selectedEffects.includes(effect);
            return (
              <button
                key={effect}
                type="button"
                onClick={() => toggleEffect(effect)}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                    : "border-[var(--line)] bg-white text-[var(--muted)]"
                }`}
              >
                {effect}
              </button>
            );
          })}
        </div>
      </div>

      <input
        name="adverseEffectsCustom"
        maxLength={300}
        placeholder="其他不良反应补充（选填，用顿号或逗号分隔）"
        className="w-full rounded-[18px] border border-[var(--line)] bg-white px-4 py-3 text-sm outline-none placeholder:text-[var(--muted)]"
      />

      <textarea
        name="notes"
        rows={2}
        maxLength={1000}
        placeholder="补充说明，例如依从性、睡眠或停换药原因"
        className="w-full rounded-[18px] border border-[var(--line)] bg-white px-4 py-3 text-sm outline-none placeholder:text-[var(--muted)]"
      />

      <SubmitButton pendingText="提交中..." className="pill pill-primary w-full justify-center">
        提交治疗记录（进入医生审核）
      </SubmitButton>
    </form>
  );
}
