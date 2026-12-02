import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { looksLikeScanner } from "@/lib/scanner";

describe("looksLikeScanner", () => {
  it("flags missing user agents, HEAD requests and known scanners", () => {
    assert.equal(looksLikeScanner(null), true);
    assert.equal(looksLikeScanner("Mozilla/5.0", "HEAD"), true);
    for (const ua of [
      "Mozilla/5.0 (compatible; Proofpoint URL Defense)",
      "Microsoft Office/16.0 (Windows NT 10.0; Microsoft Outlook 16.0)",
      "Mimecast-Scanner/1.0",
      "python-requests/2.31",
      "curl/8.4.0",
      "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/120.0",
    ]) {
      assert.equal(looksLikeScanner(ua), true, ua);
    }
  });
  it("does not flag ordinary browsers on desktop and phone", () => {
    for (const ua of [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0",
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
      "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36",
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
    ]) {
      assert.equal(looksLikeScanner(ua), false, ua);
    }
  });
});
