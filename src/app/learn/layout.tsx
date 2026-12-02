import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Security training",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function LearnLayout({ children }: { children: ReactNode }) {
  return <div className="min-h-screen">{children}</div>;
}
