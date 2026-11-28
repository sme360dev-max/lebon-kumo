import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/content";

export const dynamic = "force-static";

/** A client demo: nothing here should be indexed (the host also sends X-Robots-Tag: noindex, see vercel.json). */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" }, sitemap: `${siteUrl}/sitemap.xml` };
}
