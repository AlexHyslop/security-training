import { NextResponse } from "next/server";
import { recordSubmit } from "@/lib/phishing";

/** Records only that the practice form was used. The request body is never read. */
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  await recordSubmit(token, request.headers.get("user-agent"));
  return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
