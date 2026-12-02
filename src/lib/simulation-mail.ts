/**
 * Hand-off to our own simulation mail server (kept apart from all other app email).
 * Built for Postal's HTTP API (https://docs.postalserver.io), which runs on a UK server
 * with dedicated IPs. Needs, in Vercel:
 *   SIMULATION_MAIL_URL     e.g. https://postal.example.co.uk
 *   SIMULATION_MAIL_KEY     the Postal server API key
 *   SIMULATION_FROM_DOMAIN  the sending domain used for simulations
 * Until they are set, campaigns can be prepared and previewed but not sent.
 */

export function simulationMailConfigured(): boolean {
  return Boolean(process.env.SIMULATION_MAIL_URL && process.env.SIMULATION_MAIL_KEY && process.env.SIMULATION_FROM_DOMAIN);
}

export function simulationDomain(): string | null {
  return process.env.SIMULATION_FROM_DOMAIN ?? null;
}

export type SimulationEmail = {
  to: string;
  fromName: string;
  fromLocal: string;
  subject: string;
  text: string;
  html: string;
  campaignId: string;
};

/** Sends one simulated email. Returns true if the mail server accepted it. */
export async function sendSimulation(email: SimulationEmail): Promise<boolean> {
  if (!simulationMailConfigured()) return false;
  const base = process.env.SIMULATION_MAIL_URL!.replace(/\/+$/, "");
  if (!base.startsWith("https://")) {
    console.error("SIMULATION_MAIL_URL must use https");
    return false;
  }
  const fromLocal = email.fromLocal.replace(/[^a-z0-9._-]/gi, "").slice(0, 40) || "notifications";
  const fromName = email.fromName.replace(/["<>\r\n]/g, "").slice(0, 80);
  const response = await fetch(`${base}/api/v1/send/message`, {
    method: "POST",
    headers: {
      "X-Server-API-Key": process.env.SIMULATION_MAIL_KEY!,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      to: [email.to],
      from: `${fromName} <${fromLocal}@${process.env.SIMULATION_FROM_DOMAIN}>`,
      subject: email.subject,
      plain_body: email.text,
      html_body: email.html,
      // Lets mail filters and our own server recognise simulations.
      headers: { "X-Security-Training-Simulation": email.campaignId },
    }),
  });
  if (!response.ok) {
    console.error(`Simulation send failed with status ${response.status}`);
    return false;
  }
  const result = (await response.json().catch(() => null)) as { status?: string } | null;
  return result?.status === "success";
}
