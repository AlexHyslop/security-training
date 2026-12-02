import { NextResponse } from "next/server";
import { toCsv } from "@/lib/csv";
import { parseMonth, rollup } from "@/lib/reports";
import { getActor, mustSetUpTwoFactor } from "@/lib/session";

export async function GET(request: Request) {
  const actor = await getActor();
  if (!actor || mustSetUpTwoFactor(actor)) return new NextResponse("Not found", { status: 404 });
  let month: string;
  try {
    month = parseMonth(new URL(request.url).searchParams.get("month") ?? undefined);
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
  const data = await rollup(actor, month);
  const csv = toCsv([
    ["Customer", "Partner", "People", "Assigned", "Completed", "Completed this month", "Overdue", "Average score"],
    ...data.map((r) => [r.name, r.partner ?? "", r.people, r.assigned, r.completed, r.completed_in_month, r.overdue, r.avg_score ?? ""]),
  ]);
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="training-rollup-${month}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
