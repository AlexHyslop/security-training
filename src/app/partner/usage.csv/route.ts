import { NextResponse } from "next/server";
import { toCsv } from "@/lib/csv";
import { parseMonth, usageStatement } from "@/lib/reports";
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
  const { rows, byMsp } = await usageStatement(actor, month);
  const csv = byMsp
    ? toCsv([["MSP", "Active people"], ...rows.map((r) => [r.msp, r.active_users])])
    : toCsv([["Customer", "MSP", "Licence", "Active people"], ...rows.map((r) => [r.customer, r.msp, r.licence_state ?? "", r.active_users])]);
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="usage-${month}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
