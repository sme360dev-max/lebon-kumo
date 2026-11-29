import type { CSSProperties, ReactNode } from "react";
import data from "@/data/book-scenes.json";
import { Cut, DELIVERY_QUEUE, FUNCTION_GUESTS, Guests, QUEUE } from "@/components/BookGuests";

/**
 * The Book page's scenes: one painting per tab, in the footer illustration's style (Codex, round 15;
 * scripts/build-book-scenes.mjs), stacked from aligned layers on one aspect-locked stage (2048 x 1365).
 * Every click adds or removes exactly one person: the new one fades in with an 8px rise (400ms), the last
 * one fades out.
 *  - table (1-8 guests): the café corner; the painted guest-1 … guest-n, seated in order; the steam.
 *  - function (9-40): the party room; one painted guest per guest (components/BookGuests.tsx: the near
 *    chairs first, then standing round the room), to as many places as the room has, then the caption alone
 *    counts; a birthday brings the cake, any other occasion the painted guest raising a toast (one of them).
 *  - catering (10+): the prep counter; a platter per 10 people (1-4), the box stacks as before; the guests
 *    queue behind the customer taking the boxes (8 at most, then "+N more"); delivery shows the van (Le Bon's
 *    emblem in its blank logo circle), pick-up the hand-over at the counter; the barista is always there.
 * Gently alive (CSS loops, seamless): the pendants sway, the steam drifts, a cream light breathes, the
 * painted guests breathe, the stage drifts ±6px. A click past a limit gives the scene one small shake.
 * On submit: the table's guests lift 2px together; the cake or the glass pulses once; the van drives off
 * (or the hand-over completes). Reduced motion: still, and no fades.
 */

export type SceneKind = "table" | "function" | "catering";
type Layer = { file: string; widths: number[]; width: number; height: number; box: { x: number; y: number; w: number; h: number } };
const SCENES = data.scenes as Record<SceneKind, Record<string, Layer>>;

/** catering: box stacks for `people` */
export const boxesFor = (people: number) => (people >= 50 ? 3 : people >= 30 ? 2 : 1);

function Paint({
  scene,
  id,
  on = true,
  className = "",
  style,
  eager,
  children,
  person,
}: {
  scene: SceneKind;
  id: string;
  on?: boolean;
  className?: string;
  style?: CSSProperties;
  eager?: boolean;
  children?: ReactNode;
  /** one of the guests (counted as a person) */
  person?: boolean;
}) {
  const layer = SCENES[scene][id];
  const { x, y, w, h } = layer.box;
  const srcSet = (ext: string) => layer.widths.map((width) => `${layer.file}-${width}.${ext} ${width}w`).join(", ");
  // the layer's share of the stage: about 780px wide on desktop, 390px on phones
  const sizes = `(max-width: 767px) ${Math.ceil(3.9 * w)}px, ${Math.ceil(7.8 * w)}px`;
  return (
    <div
      className={`pscene-layer ${className}`}
      data-layer={id}
      data-on={on || undefined}
      data-person={(person && on) || undefined}
      style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%`, ...style }}
    >
      <picture>
        <source type="image/avif" srcSet={srcSet("avif")} sizes={sizes} />
        <source type="image/webp" srcSet={srcSet("webp")} sizes={sizes} />
        <img src={`${layer.file}-${layer.width}.webp`} width={layer.width} height={layer.height} alt="" loading={eager ? "eager" : "lazy"} decoding="async" draggable={false} />
      </picture>
      {children}
    </div>
  );
}

/** a small, steady phase offset per layer for the breathing loops */
const breathe = (i: number): CSSProperties => ({ ["--breath" as string]: `${5 + ((i * 7) % 5) * 0.5}s`, ["--phase" as string]: `${-((i * 1.3) % 5).toFixed(1)}s` });

export function BookScene({
  kind,
  count,
  done = false,
  occasion = "",
  bump = 0,
  method = "pick-up",
  caption,
  label,
  testId,
}: {
  kind: SceneKind;
  /** guests (table / function) or people (catering) */
  count: number;
  /** the request was sent */
  done?: boolean;
  /** function: a birthday brings the cake; anything else, a raised glass */
  occasion?: string;
  /** a click past a limit: each new value shakes the scene once */
  bump?: number;
  /** catering: how the order travels */
  method?: "pick-up" | "delivery";
  caption?: string;
  label: string;
  testId?: string;
}) {
  let layers: ReactNode;
  let shown = 0;
  let more = 0;
  if (kind === "table") {
    shown = Math.max(1, Math.min(8, count));
    // the nearest guests (1, 2) are drawn last, over the ones further down the table
    layers = (
      <>
        <Paint scene="table" id="pendant-1" className="pscene-sway" />
        <Paint scene="table" id="pendant-2" className="pscene-sway pscene-sway--b" />
        {[8, 7, 6, 5, 4, 3, 2, 1].map((n) => (
          <Paint key={n} scene="table" id={`guest-${n}`} on={n <= shown} className="pscene-guest pscene-breathe" style={breathe(n)} person />
        ))}
        <Paint scene="table" id="steam" on={shown >= 2} className="pscene-steam" />
      </>
    );
  } else if (kind === "function") {
    // one person per guest: the guest giving the toast (any occasion but a birthday) is one of them; past the
    // room's places the scene stays full and the caption counts the rest
    const birthday = /birthday/i.test(occasion);
    const crowd = Math.max(0, Math.min(FUNCTION_GUESTS.length, count - (birthday ? 0 : 1)));
    shown = crowd + (birthday ? 0 : 1);
    layers = (
      <>
        <Guests n={crowd} places={FUNCTION_GUESTS} />
        {/* the painting's own foreground, over whoever is behind it: the tablecloth, then the near chairs */}
        <Cut id="function-fg-table" z={1150} />
        <Cut id="function-fg-chairs" z={1230} />
        <Paint scene="function" id="toast" on={!birthday} className="pscene-moment" person={!birthday} style={{ zIndex: 990 }} />
        <Paint scene="function" id="cake" on={birthday} className="pscene-moment" style={{ zIndex: 1100 }} />
      </>
    );
  } else {
    // a platter for every 10 people (1-4 drawn), the boxes stacked as before; the guests queue behind the
    // customer taking the boxes (with no customer, for a delivery, the line starts at the counter)
    const platters = Math.max(1, Math.min(4, Math.ceil(count / 10)));
    const delivery = method === "delivery";
    const stacks = boxesFor(count);
    const queue = delivery ? DELIVERY_QUEUE : QUEUE;
    shown = Math.min(queue.length, count);
    more = Math.max(0, count - queue.length);
    layers = (
      <>
        <Paint scene="catering" id="van" on={delivery} className="pscene-van" style={{ zIndex: 2 }}>
          {/* the van's logo circle was painted blank: Le Bon's own emblem goes in it (public/brand) */}
          <span className="pscene-van-logo mark mark-emblem" data-testid="van-logo" />
        </Paint>
        <Paint scene="catering" id="staff" className="pscene-breathe" style={{ ...breathe(1), zIndex: 4 }} />
        {/* the hand-over (two halves, so they stay still together): the barista behind the platters, the customer in front of them and of the queue */}
        <Cut id="catering-handover-staff" on={!delivery} z={5} className="pscene-handover" />
        {[1, 2, 3, 4].map((n) => (
          <Paint key={n} scene="catering" id={`board-${n}`} on={n <= platters} style={{ zIndex: 6 }} />
        ))}
        {[1, 2, 3].map((n) => (
          <Paint key={n} scene="catering" id={`boxes-${n}`} on={n <= stacks} style={{ zIndex: 6 }} />
        ))}
        <Guests key={method} n={shown} places={queue} />
        <Cut id="catering-handover-guest" on={!delivery} z={61} className="pscene-handover" />
      </>
    );
  }
  return (
    <figure className="pscene" role="img" aria-label={label} data-testid={testId} data-kind={kind} data-shown={shown} data-done={done || undefined} data-bump={bump ? (bump % 2 ? "a" : "b") : undefined}>
      <div className="pscene-stage">
        <Paint scene={kind} id="base" className="pscene-base" eager />
        {layers}
        <div className="pscene-light" />
      </div>
      {more > 0 && (
        <p className="pscene-more" data-testid="scene-more">
          +{more} more
        </p>
      )}
      {caption && (
        <figcaption className="pscene-caption" aria-hidden="true" data-testid="scene-caption">
          {caption}
        </figcaption>
      )}
    </figure>
  );
}
