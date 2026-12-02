import { NextResponse } from "next/server";
import { toCsv } from "@/lib/csv";
import { getActor, mustSetUpTwoFactor } from "@/lib/session";
import { getCustomer } from "@/lib/tenants";
import { customerReport } from "@/lib/training";
import { parseId } from "@/lib/validation";

/** Training report export. Same checks as the pages: signed in, two-factor where required, customer beneath. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getActor();
  if (!actor || mustSetUpTwoFactor(actor)) return new NextResponse("Not found", { status: 404 });
  let id: string;
  try {
    id = parseId((await params).id);
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
  const customer = await getCustomer(actor, id);
  if (!customer) return new NextResponse("Not found", { status: 404 });

  const rows = await customerReport(actor, customer.id);
  const csv = toCsv([
    ["Name", "Email", "Department", "Course", "Due", "Status", "Best score", "Completed", "Certificate"],
    ...rows.map((r) => [
      r.name,
      r.email,
      r.department,
      r.course,
      r.dueOn ?? "",
      r.status.replace("_", " "),
      r.bestScore ?? "",
      r.completedAt ? r.completedAt.toISOString().slice(0, 10) : "",
      r.certificateCode ?? "",
    ]),
  ]);
  const safeName = customer.name.replace(/[^A-Za-z0-9 _-]/g, "").trim().replace(/\s+/g, "-") || "customer";
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="training-report-${safeName}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
