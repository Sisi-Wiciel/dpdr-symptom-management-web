type StatusBannerProps = {
  tone: "success" | "error" | "crisis";
  title: string;
  message: string;
};

const toneStyles: Record<StatusBannerProps["tone"], string> = {
  success: "border-[rgba(11,125,118,0.28)] bg-[rgba(216,240,235,0.85)] text-[var(--accent-ink)]",
  error: "border-[rgba(191,111,63,0.35)] bg-[rgba(191,111,63,0.12)] text-[#7c3515]",
  crisis: "border-[#b91c1c] bg-[#fef2f2] text-[#7f1d1d]",
};

export function StatusBanner({ tone, title, message }: StatusBannerProps) {
  return (
    <div
      role={tone === "error" || tone === "crisis" ? "alert" : "status"}
      className={`rounded-[24px] border px-6 py-4 text-sm leading-6 ${toneStyles[tone]}`}
    >
      <p className="font-semibold">{title}</p>
      <p className="mt-1">{message}</p>
    </div>
  );
}
