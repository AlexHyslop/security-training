import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { emailMonthlySummaries, emailNewAssignments, pruneLinks, sendReminders, snapshotUsage } from "@/lib/jobs";
import { sendDueCampaigns } from "@/lib/phishing";
import { deliverAllProgrammes } from "@/lib/programmes";

/**
 * Daily jobs, called by Vercel Cron (see vercel.json). Vercel sends
 * "Authorization: Bearer <CRON_SECRET>"; without CRON_SECRET set, nothing runs.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret ?? ""}`;
  const ok =
    Boolean(secret) &&
    given.length === expected.length &&
    timingSafeEqual(Buffer.from(given), Buffer.from(expected));
  if (!ok) return new NextResponse("Unauthorised", { status: 401 });

  const usage = await snapshotUsage();
  const delivered = await deliverAllProgrammes();
  const invited = await emailNewAssignments(delivered.map((d) => d.id));
  const reminders = await sendReminders();
  const summaries = await emailMonthlySummaries();
  const simulations = await sendDueCampaigns();
  const pruned = await pruneLinks();
  const report = { usage, delivered: delivered.length, invited, reminders, summaries, simulations, pruned };
  console.log(`[cron] ${JSON.stringify(report)}`);
  return NextResponse.json(report);
}
