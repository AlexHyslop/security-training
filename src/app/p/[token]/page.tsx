import type { Metadata } from "next";
import { headers } from "next/headers";
import { recordVisit } from "@/lib/phishing";
import { Landing } from "./landing";

export const metadata: Metadata = {
  title: "Sign in",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/** Landing page for a simulated phishing link. Every request is a "visit"; see landing.tsx for clicks. */
export default async function SimulationLanding({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const visit = await recordVisit(token, (await headers()).get("user-agent"));
  if (!visit) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-3 px-6">
        <h1 className="text-xl font-bold">This link is no longer active</h1>
      </main>
    );
  }
  return <Landing token={token} landing={visit.landing} lesson={visit.lesson} customerName={visit.customerName} />;
}
