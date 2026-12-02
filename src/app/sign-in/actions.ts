"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { clientIp, recordAuthEvent } from "@/lib/auth-events";

export async function signOut(): Promise<void> {
  const requestHeaders = await headers();
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  await getAuth().api.signOut({ headers: requestHeaders });
  if (session) {
    await recordAuthEvent({
      event: "sign_out",
      userId: session.user.id,
      email: session.user.email,
      ipAddress: clientIp(requestHeaders),
      userAgent: requestHeaders.get("user-agent"),
    });
  }
  redirect("/sign-in");
}
