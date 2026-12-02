/**
 * Email security services (Proofpoint URL Defense, Microsoft Safe Links, Mimecast,
 * Barracuda and others) open links before people do. A request only counts as a real
 * click when a browser later confirms it with a human interaction (see /p/[token]).
 * This list marks obvious automated visitors so they are counted separately.
 */
const SCANNER_PATTERNS = [
  /bot|crawler|spider|preview|scanner|curl|wget|python|java\/|go-http|okhttp|libwww|headless/i,
  /proofpoint|urldefense|safelinks|mimecast|barracuda|forcepoint|sophos|trendmicro|fortinet|checkpoint|zscaler|symantec|messagelabs|cisco|ironport|microsoft office|outlook-ios|ms-office/i,
];

export function looksLikeScanner(userAgent: string | null | undefined, method = "GET"): boolean {
  if (method === "HEAD") return true;
  if (!userAgent) return true;
  return SCANNER_PATTERNS.some((p) => p.test(userAgent));
}
