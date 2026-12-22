"use client";

import { useState } from "react";

import { signConsentAction } from "@/app/(workspace)/patient/actions";
import { SubmitButton } from "@/components/submit-button";

type EConsentGateProps = {
  projectId: string;
  projectTitle: string;
  consentVersion: string;
  consentTitle: string;
  consentBody: string;
};

export function EConsentGate({
  projectId,
  projectTitle,
  consentVersion,
  consentTitle,
  consentBody,
}: EConsentGateProps) {
  const [agreedStudy, setAgreedStudy] = useState(false);
  const [agreedSensitiveData, setAgreedSensitiveData] = useState(false);

  return (
    <section className="surface-card-strong rounded-[32px] p-8 md:p-10">
      <span className="eyebrow">eConsent required · {consentVersion}</span>
      <h2 className="display-heading mt-4 text-3xl font-semibold text-[var(--ink)]">{consentTitle}</h2>
      <p className="mt-2 text-sm text-[var(--muted)]">课题：{projectTitle}</p>

      <div className="mt-6 max-h-80 overflow-y-auto whitespace-pre-line rounded-[24px] border border-[var(--line)] bg-white/85 p-6 text-sm leading-7 text-[var(--ink)]">
        {consentBody ||
          "参与本课题前，请确认您已了解研究目的、数据脱敏保护措施及自愿退出权。系统收集的心理健康与用药数据属于敏感个人信息，需取得您的单独同意。"}
      </div>

      <form action={signConsentAction} className="mt-6 space-y-4">
        <input type="hidden" name="projectId" value={projectId} />
        <input type="hidden" name="consentVersion" value={consentVersion} />

        <label className="flex cursor-pointer items-start gap-3 rounded-[20px] border border-[var(--line)] bg-white/80 px-4 py-4 text-sm text-[var(--ink)]">
          <input
            type="checkbox"
            name="agreedStudy"
            value="true"
            checked={agreedStudy}
            onChange={(event) => setAgreedStudy(event.target.checked)}
            className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
          />
          <span>我已充分阅读并理解上述知情同意书内容，自愿参与本研究。</span>
        </label>

        <label className="flex cursor-pointer items-start gap-3 rounded-[20px] border border-[var(--line)] bg-white/80 px-4 py-4 text-sm text-[var(--ink)]">
          <input
            type="checkbox"
            name="agreedSensitiveData"
            value="true"
            checked={agreedSensitiveData}
            onChange={(event) => setAgreedSensitiveData(event.target.checked)}
            className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
          />
          <span>
            <strong>单独同意：</strong>
            我明确同意本系统按《个人信息保护法》要求采集并去标识化处理我的精神心理症状量表、治疗用药及不良反应等敏感个人信息。
          </span>
        </label>

        <SubmitButton
          pendingText="签署中..."
          disabled={!agreedStudy || !agreedSensitiveData}
          className="pill pill-primary w-full justify-center"
        >
          签署电子知情同意并开始记录
        </SubmitButton>
      </form>
    </section>
  );
}
