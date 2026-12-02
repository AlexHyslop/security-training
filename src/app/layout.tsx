import type { Metadata } from "next";
import { IBM_Plex_Mono, Manrope } from "next/font/google";
import type { ReactNode } from "react";
import { PRODUCT_NAME } from "@/lib/brand";
import "./globals.css";

// Fonts are downloaded at build time and served from this origin (CSP font-src 'self').
const appFont = Manrope({ subsets: ["latin"], variable: "--font-app" });
const codeFont = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-code" });

export const metadata: Metadata = {
  title: { default: PRODUCT_NAME, template: `%s · ${PRODUCT_NAME}` },
  description: "White-label security awareness and phishing training for MSPs.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${appFont.variable} ${codeFont.variable}`}>
      <body className="min-h-screen bg-canvas font-sans text-ink antialiased">
        {children}
      </body>
    </html>
  );
}
