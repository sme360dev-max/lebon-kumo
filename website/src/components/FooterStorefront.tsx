import type { CSSProperties } from "react";
import { image } from "@/lib/content";
import colors from "@/data/footer-colors.json";

const ALT = "Illustration of Le Bon Coffee House & Bar's shopfront in Dernancourt";

type Side = "left" | "right";
/** the scene continued in flat colour beside the picture: sky, paving, a thin kerb, the road, level with its lines */
const band = (side: Side) => {
  const pc = (v: number) => `${(v * 100).toFixed(2)}%`;
  const { skyTop, skyBottom, pavingColor, kerbColor, roadColor, pavingTopY, kerbY, roadY } = colors;
  return `linear-gradient(to bottom, ${skyTop[side]} 0%, ${skyBottom[side]} ${pc(pavingTopY[side])}, ${pavingColor[side]} ${pc(pavingTopY[side])}, ${pavingColor[side]} ${pc(kerbY[side])}, ${kerbColor[side]} ${pc(kerbY[side])}, ${kerbColor[side]} ${pc(roadY[side])}, ${roadColor[side]} ${pc(roadY[side])}, ${roadColor[side]} 100%)`;
};

/**
 * The footer illustration (scripts/build-footer.mjs): the client's own painting of Le Bon's shopfront, with
 * its real lettering and logo; nothing is painted into it or laid over it.
 *  - 768px and up: a full-bleed band (340-560px tall). In its centre the painting widened to 2:1 by
 *    stretching its plain areas only, at the band's full height and its own width (never cropped, never
 *    stretched by CSS); its outer edges fade into flat colour bands that continue the sky, the paving, the
 *    kerb and the road at the same heights on each side.
 *  - phones: the original 3:2 painting, whole, at the full width.
 * One <picture>: the browser loads only the one it shows (lazy); the band's height is set before it loads.
 */
export function FooterStorefront() {
  const wide = image("footer-2x1");
  const phone = image("footer-phone");
  const srcSet = (img: typeof wide, ext: string) => img.widths.map((w) => `${img.file}-${w}.${ext} ${w}w`).join(", ");
  // AVIF at every width; WebP only at the largest (scripts/prune-webp.mjs keeps one per image)
  const webp = (img: typeof wide) => `${img.file}-${img.widths.at(-1)}.webp ${img.widths.at(-1)}w`;
  // the picture is twice the band's height wide: clamp(680px, 60vw, 1120px)
  const wideSizes = "clamp(680px, 60vw, 1120px)";
  return (
    <div className="lfooter-scenes" data-testid="footer-band">
      <div className="lfooter-scene" data-testid="footer-scene" style={{ "--band-left": band("left"), "--band-right": band("right") } as CSSProperties}>
        <picture className="lfooter-scene-pic">
          <source media="(min-width: 768px)" type="image/avif" srcSet={srcSet(wide, "avif")} sizes={wideSizes} />
          <source media="(min-width: 768px)" type="image/webp" srcSet={webp(wide)} sizes={wideSizes} />
          <source type="image/avif" srcSet={srcSet(phone, "avif")} sizes="100vw" />
          <source type="image/webp" srcSet={webp(phone)} sizes="100vw" />
          <img
            className="lfooter-scene-img"
            src={`${phone.file}-${phone.widths.at(-1)}.webp`}
            width={phone.width}
            height={phone.height}
            alt={ALT}
            loading="lazy"
            decoding="async"
            draggable={false}
            data-source={phone.source}
          />
        </picture>
      </div>
    </div>
  );
}
