import { notFound } from "next/navigation";
import { parseMonth } from "@/lib/reports";
import { UserError } from "@/lib/validation";

export function monthParam(raw: string | undefined): string {
  try {
    return parseMonth(raw);
  } catch (error) {
    if (error instanceof UserError) notFound();
    throw error;
  }
}

export function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
}
