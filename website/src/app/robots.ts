import type { MetadataRoute } from "next";
import { indexable, siteUrl } from "@/lib/content";

export const dynamic = "force-static";

/** Indexable once NEXT_PUBLIC_SITE_URL names the real address (lib/content); until then, a hidden preview. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: indexable ? { userAgent: "*", allow: "/" } : { userAgent: "*", disallow: "/" },
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
