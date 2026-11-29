import type { CSSProperties } from "react";
import data from "@/data/book-guests.json";

/**
 * The Book page's painted guests (scripts/build-guests.mjs, from the round-19 cast painted in the scenes'
 * style). Every place is drawn from the start and the first `n` are on, so a click only fades one person in
 * (or the last one out): +1 adds the next place, -1 takes away the last one added.
 *
 *  - function: one guest per near-row chair (seen from behind, nearest the cake first), then standing
 *    guests round the room; the tablecloth and the near chairs are cut from the painting and drawn over
 *    them, so whoever sits or stands behind them is covered as in a painting. The far chairs stay empty.
 *  - catering: a queue behind the customer taking the boxes, facing the counter, each a step further back.
 */

export type Guest = { who: string; pose: string; id: string; x: number; y: number; s: number; mirror: boolean; z: number; left: number; top: number; w: number; h: number; where?: string };
type Figure = { file: string; widths: number[]; w: number; h: number; feetX: number };
type Layer = { file: string; widths: number[]; width: number; height: number; box: { x: number; y: number; w: number; h: number } };

const FIGURES = data.figures as Record<string, Figure>;
const LAYERS = data.layers as Record<string, Layer>;
export const FUNCTION_GUESTS = data.function as Guest[];
export const QUEUE = data.catering.queue as Guest[];
export const DELIVERY_QUEUE = data.catering.delivery as Guest[];
const W = data.canvas.width;
const H = data.canvas.height;

function Person({ guest, on, index }: { guest: Guest; on: boolean; index: number }) {
  const fig = FIGURES[guest.id];
  const srcSet = (ext: string) => fig.widths.map((width) => `${fig.file}-${width}.${ext} ${width}w`).join(", ");
  const sizes = `(max-width: 767px) ${Math.ceil((390 * guest.w) / W)}px, ${Math.ceil((780 * guest.w) / W)}px`;
  const style: CSSProperties = {
    left: `${(guest.left / W) * 100}%`,
    top: `${(guest.top / H) * 100}%`,
    width: `${(guest.w / W) * 100}%`,
    height: `${(guest.h / H) * 100}%`,
    zIndex: guest.z,
  };
  const last = fig.widths.at(-1)!;
  return (
    <div className="pscene-person" data-on={on || undefined} data-person={on || undefined} data-slot={index} data-who={guest.who} data-pose={guest.pose} style={style}>
      <picture style={guest.mirror ? { transform: "scaleX(-1)" } : undefined}>
        <source type="image/avif" srcSet={srcSet("avif")} sizes={sizes} />
        <source type="image/webp" srcSet={srcSet("webp")} sizes={sizes} />
        <img src={`${fig.file}-${last}.webp`} width={last} height={Math.round((last * fig.h) / fig.w)} alt="" loading="lazy" decoding="async" draggable={false} />
      </picture>
    </div>
  );
}

/** the places, the first `n` on */
export function Guests({ n, places }: { n: number; places: Guest[] }) {
  const shown = Math.max(0, Math.min(places.length, n));
  return (
    <>
      {places.map((guest, i) => (
        <Person key={i} guest={guest} index={i} on={i < shown} />
      ))}
    </>
  );
}

/** a layer cut from a painting (the function's tablecloth and chairs, the kitchen's hand-over) */
export function Cut({ id, z, className = "", on = true }: { id: string; z: number; className?: string; on?: boolean }) {
  const layer = LAYERS[id];
  const { x, y, w, h } = layer.box;
  const srcSet = (ext: string) => layer.widths.map((width) => `${layer.file}-${width}.${ext} ${width}w`).join(", ");
  const sizes = `(max-width: 767px) ${Math.ceil(3.9 * w)}px, ${Math.ceil(7.8 * w)}px`;
  return (
    <div className={`pscene-layer ${className}`} data-layer={id} data-on={on || undefined} style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%`, zIndex: z }}>
      <picture>
        <source type="image/avif" srcSet={srcSet("avif")} sizes={sizes} />
        <source type="image/webp" srcSet={srcSet("webp")} sizes={sizes} />
        <img src={`${layer.file}-${layer.width}.webp`} width={layer.width} height={layer.height} alt="" loading="lazy" decoding="async" draggable={false} />
      </picture>
    </div>
  );
}
