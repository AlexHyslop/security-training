import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { pruneLinks, sendReminders, snapshotUsage } from "@/lib/jobs";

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
  const reminders = await sendReminders();
  const pruned = await pruneLinks();
  console.log(`[cron] usage snapshots ${usage}, reminders ${reminders}, links pruned ${pruned}`);
  return NextResponse.json({ usage, reminders, pruned });
}
