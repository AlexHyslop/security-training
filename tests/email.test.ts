import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { emailConfigured, escapeHtml, sendEmails, simpleEmail } from "@/lib/email";
import { renderEmail } from "@/lib/phishing-render";

describe("app email", () => {
  it("escapes HTML", () => assert.equal(escapeHtml(`<a href="x">'&`), "&lt;a href=&quot;x&quot;&gt;&#39;&amp;"));
  it("escapes every value and refuses a bad accent colour", () => {
    const { html, text } = simpleEmail({
      heading: "<h1>Hi</h1>",
      paragraphs: ["Hello <b>Jo</b>"],
      buttonLabel: "Go",
      url: 'https://x.example/l/abc?"onmouseover=alert(1)',
      accent: "red;background:url(evil)",
    });
    assert.ok(!html.includes("<b>Jo</b>"));
    assert.ok(!html.includes('"onmouseover'));
    assert.ok(html.includes("#0f766e"), "invalid accent should fall back to the default");
    assert.ok(text.includes("https://x.example/l/abc"));
  });
  it("sends nothing when Resend is not configured", async () => {
    delete process.env.RESEND_API_KEY;
    assert.equal(emailConfigured(), false);
    assert.equal(await sendEmails([{ to: "a@example.com", subject: "s", text: "t", html: "h" }]), 0);
  });
});

describe("phishing email rendering", () => {
  const body = "Dear {{first_name}},\n\nConfirm <b>now</b>.\n\nKeep my password: {{link}}\n\nIT";
  const url = "https://app.example/p/TOKEN?a=1&b=2";
  it("fills placeholders in the text version", () => {
    const { text } = renderEmail(body, "Jo", url);
    assert.ok(text.startsWith("Dear Jo,"));
    assert.ok(text.includes(`Keep my password: ${url}`));
  });
  it("escapes template and name in HTML and turns 'label: {{link}}' into a link", () => {
    const { html } = renderEmail(body, "<script>x</script>", url);
    assert.ok(!html.includes("<script>"));
    assert.ok(!html.includes("<b>now</b>"));
    assert.ok(html.includes('<a href="https://app.example/p/TOKEN?a=1&amp;b=2">Keep my password</a>'));
  });
  it("links a bare {{link}} too", () => {
    assert.ok(renderEmail("Go {{link}}", "Jo", url).html.includes(`<a href="https://app.example/p/TOKEN?a=1&amp;b=2">`));
  });
});
