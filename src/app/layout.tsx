import type { Metadata } from "next";
import { Manrope } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const appFont = Manrope({ subsets: ["latin"], variable: "--font-app" });

export const metadata: Metadata = {
  title: "Security Training",
  description: "Security awareness and phishing training",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={appFont.variable}>
      <body className="min-h-screen bg-canvas font-sans text-ink antialiased">
        {children}
      </body>
    </html>
  );
}
