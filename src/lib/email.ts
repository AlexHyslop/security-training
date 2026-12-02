/**
 * App email (invitations, reminders, reports) through Resend's HTTP API.
 * Not for phishing simulations, which go through our own mail server (phase 3).
 *
 * Needs RESEND_API_KEY and EMAIL_FROM (e.g. "Security Training <training@example.com>")
 * in Vercel. Without them nothing is sent and callers fall back to showing links.
 * Email bodies and links are never logged.
 */

export type Email = { to: string; subject: string; text: string; html: string };

export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

/** Sends up to 100 emails per request. Returns how many Resend accepted. */
export async function sendEmails(emails: Email[]): Promise<number> {
  if (!emailConfigured() || emails.length === 0) return 0;
  let sent = 0;
  for (let i = 0; i < emails.length; i += 100) {
    const batch = emails.slice(i, i + 100).map((e) => ({
      from: process.env.EMAIL_FROM,
      to: [e.to],
      subject: e.subject,
      text: e.text,
      html: e.html,
    }));
    const response = await fetch("https://api.resend.com/emails/batch", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(batch),
    });
    if (response.ok) {
      sent += batch.length;
    } else {
      console.error(`Email batch failed with status ${response.status}`);
    }
  }
  return sent;
}

/** Escapes text for HTML email bodies. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** A plain, accessible email with one button. All values are escaped. */
export function simpleEmail(opts: {
  heading: string;
  paragraphs: string[];
  buttonLabel: string;
  url: string;
  accent: string;
}): { text: string; html: string } {
  const text = [opts.heading, "", ...opts.paragraphs, "", `${opts.buttonLabel}: ${opts.url}`].join("\n");
  const accent = /^#[0-9a-f]{6}$/i.test(opts.accent) ? opts.accent : "#0f766e";
  const html = `<!doctype html><html><body style="margin:0;background:#f3f5f8;font-family:Arial,sans-serif;color:#2e3442">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e3e7ee;border-radius:12px">
<tr><td style="padding:32px">
<h1 style="margin:0 0 16px;font-size:20px">${escapeHtml(opts.heading)}</h1>
${opts.paragraphs.map((p) => `<p style="margin:0 0 12px;font-size:15px;line-height:1.5">${escapeHtml(p)}</p>`).join("\n")}
<p style="margin:24px 0 0"><a href="${escapeHtml(opts.url)}" style="display:inline-block;background:${accent};color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:999px">${escapeHtml(opts.buttonLabel)}</a></p>
</td></tr></table></td></tr></table></body></html>`;
  return { text, html };
}
