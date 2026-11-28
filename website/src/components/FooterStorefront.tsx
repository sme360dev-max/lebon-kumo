import { image } from "@/lib/content";
import { Picture } from "@/components/Picture";

const ALT = "Illustration of Le Bon Coffee House & Bar's shopfront in Dernancourt";

/**
 * The footer illustration (scripts/build-footer.mjs): the client-approved drawing of Le Bon's
 * shopfront, with its real lettering and logo drawn in by the client. Nothing is overlaid, masked,
 * mirrored or extended; the site only crops it:
 *  - desktop: full bleed (~2.26:1), the wall logo, the fascia and the whole shopfront in view. It is
 *    never upscaled more than 1.15x: wider than that it is capped and centred on the footer's light blue.
 *  - phones: its own 4:3 crop on the wall logo, the fascia and the door (the fascia stays legible).
 * Only the one that is shown is ever loaded (lazy, and the other is display: none); each box keeps the
 * picture's aspect ratio, so nothing shifts as it loads.
 */
export function FooterStorefront() {
  return (
    <div className="lfooter-scenes" data-testid="footer-band">
      <div className="lfooter-scene lfooter-scene--wide" data-testid="footer-scene-wide">
        <Picture image={image("footer-final-wide")} sizes="(min-width: 1924px) 1923px, 100vw" alt={ALT} className="lfooter-scene-pic" imgClassName="lfooter-scene-img" />
      </div>
      <div className="lfooter-scene lfooter-scene--phone" data-testid="footer-scene-phone">
        <Picture image={image("footer-final-phone")} sizes="(max-width: 767px) 100vw, 1px" alt={ALT} className="lfooter-scene-pic" imgClassName="lfooter-scene-img" />
      </div>
    </div>
  );
}
