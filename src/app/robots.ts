import type { MetadataRoute } from "next";
import { appBaseURL } from "@/lib/base-url";

/**
 * Only the public marketing pages are for search engines. Consoles, learner and
 * phishing links, invitations and the API are not (their pages also send noindex
 * where it matters; this is a second line).
 */
export default function robots(): MetadataRoute.Robots {
  const production = process.env.VERCEL_ENV === "production";
  return {
    rules: production
      ? [{ userAgent: "*", allow: ["/", "/partners", "/security"], disallow: ["/partner$", "/partner/", "/learn", "/l/", "/p/", "/invite/", "/api/", "/sign-in"] }]
      : // Preview deployments are never indexed.
        [{ userAgent: "*", disallow: "/" }],
    sitemap: production ? `${appBaseURL()}/sitemap.xml` : undefined,
  };
}
