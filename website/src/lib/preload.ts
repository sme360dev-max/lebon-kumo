import { preload } from "react-dom";
import type { ImageAsset } from "@/lib/content";

/**
 * Preload an image (AVIF, the format every current browser takes first) with
 * its srcset and sizes, at high priority. Next hoists it into <head>, so the
 * browser starts the download before it has parsed the page or its CSS.
 */
export function preloadImage(image: ImageAsset, sizes: string) {
  preload(`${image.file}-${image.widths.at(-1)}.avif`, {
    as: "image",
    type: "image/avif",
    fetchPriority: "high",
    imageSrcSet: image.widths.map((w) => `${image.file}-${w}.avif ${w}w`).join(", "),
    imageSizes: sizes,
  });
}
