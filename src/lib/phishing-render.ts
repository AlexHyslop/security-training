import { escapeHtml } from "@/lib/email";

/** Fills a template for one person. Text is escaped for the HTML version. */
export function renderEmail(body: string, firstName: string, url: string) {
  const text = body.replaceAll("{{first_name}}", firstName).replaceAll("{{link}}", url);
  const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#222">${escapeHtml(body)
    .replaceAll("{{first_name}}", escapeHtml(firstName))
    .split(/\n{2,}/)
    .map((p) => `<p>${p.replace(/\n/g, "<br>")}</p>`)
    .join("")
    .replace(/([^<>]*?):\s*\{\{link\}\}/g, (_m, label: string) => `<a href="${escapeHtml(url)}">${label.trim()}</a>`)
    .replaceAll("{{link}}", `<a href="${escapeHtml(url)}">${escapeHtml(url)}</a>`)}</body></html>`;
  return { text, html };
}
