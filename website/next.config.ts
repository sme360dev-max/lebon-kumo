import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

/** What the café changed in the admin, pulled by scripts/pull-content.mjs (src/lib/cms.ts). The demo has none. */
const contentFile = path.join(import.meta.dirname, ".cms", "content.json");
const cmsContent = process.env.NEXT_PUBLIC_DEMO !== "1" && existsSync(contentFile) ? readFileSync(contentFile, "utf8") : "";

const nextConfig: NextConfig = {
  // Static export: `next build` writes plain HTML/CSS/JS to ./out (Cloudflare Pages ready).
  output: "export",
  trailingSlash: true,
  // Images are pre-optimised to AVIF/WebP by scripts/build-images.mjs, so the
  // server-side optimiser (unavailable in a static export) is switched off.
  images: { unoptimized: true },
  devIndicators: false,
  env: { CMS_CONTENT: cmsContent },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
