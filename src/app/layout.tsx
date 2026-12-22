import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CDS DPDR | Symptom Management Platform",
  description:
    "DPDR patient self-monitoring, clinician review, and research project coordination in one study-first workspace.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
