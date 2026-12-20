import type { MetadataRoute } from "next";
import { pages, site } from "@/lib/site";
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    "",
    "pricing",
    "waitlist",
    "contact",
    ...Object.entries(pages)
      .filter(([, p]) => !p.legal)
      .map(([k]) => k),
  ].map((p) => ({ url: `${site.url}/${p}` }));
}
