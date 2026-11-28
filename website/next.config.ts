import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Static export: `next build` writes plain HTML/CSS/JS to ./out (Cloudflare Pages ready).
  output: "export",
  trailingSlash: true,
  // Images are pre-optimised to AVIF/WebP by scripts/build-images.mjs, so the
  // server-side optimiser (unavailable in a static export) is switched off.
  images: { unoptimized: true },
  devIndicators: false,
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
