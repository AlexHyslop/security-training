import { NextResponse } from "next/server";
import { recordClick } from "@/lib/phishing";

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  await recordClick(token, request.headers.get("user-agent"));
  return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
