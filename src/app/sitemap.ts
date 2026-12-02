import type { MetadataRoute } from "next";
import { appBaseURL } from "@/lib/base-url";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = appBaseURL();
  return ["/", "/partners", "/security"].map((path) => ({ url: `${base}${path === "/" ? "" : path}` }));
}
