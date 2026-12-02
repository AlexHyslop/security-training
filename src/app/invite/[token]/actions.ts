"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { clientIp } from "@/lib/auth-events";
import { acceptInvitation, parsePassword } from "@/lib/invitations";
import { type FormState, parseName, text, toFormError } from "@/lib/validation";

export async function acceptInvitationAction(_state: FormState, form: FormData): Promise<FormState> {
  try {
    const requestHeaders = await headers();
    await acceptInvitation(
      text(form, "token"),
      {
        name: parseName(text(form, "name")),
        password: parsePassword(text(form, "password"), text(form, "confirm")),
      },
      { ipAddress: clientIp(requestHeaders), userAgent: requestHeaders.get("user-agent") },
    );
  } catch (error) {
    return toFormError(error);
  }
  // Sign in through the normal, rate-limited route (and set up two-factor if required).
  redirect("/sign-in?error=invited");
}
