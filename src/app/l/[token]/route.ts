import { NextResponse } from "next/server";
import { exchangeLinkToken, LEARNER_COOKIE, makeSessionValue } from "@/lib/learner";

/**
 * Personal learner link. Swaps the token for a short-lived signed cookie and sends the
 * learner on without the token in the address. Opening it changes nothing else, so an
 * email security scanner that follows the link does no harm.
 */
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const linkId = await exchangeLinkToken(token);
  const target = new URL(linkId ? "/learn" : "/learn/expired", request.url);
  const response = NextResponse.redirect(target, 303);
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set("Cache-Control", "no-store");
  if (linkId) {
    const { value, maxAge } = makeSessionValue(linkId);
    response.cookies.set(LEARNER_COOKIE, value, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/learn",
      maxAge,
    });
  }
  return response;
}
