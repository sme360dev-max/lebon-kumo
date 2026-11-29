"use client";

import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Seal } from "@/components/Seal";

/**
 * "Le Bon Guest Book" on /login and /signup: the sign-in lives inside a notebook built in code.
 *  - On load it lies closed: a navy linen cover with Le Bon's logo debossed in pale gold, an elastic band
 *    and a ribbon. After ~500ms the band slips off and the cover swings open on its hinge (900ms, a shade
 *    moving across it) to the spread. A tap, or focusing a field, opens it at once; reduced motion: open.
 *  - The spread (about 900px on desktop): the left page and the right page are given by the caller (the
 *    title, the tabs; the fields, the stamp button). Phones show one page at a time (`page`), and turn the
 *    leaf between them.
 *  - A small fountain pen (drawn in code, no hand) glides to wherever the writing is: the end of the text
 *    in the focused field, the newest glyph of a written line, or the doodle being drawn.
 *  - `turn`: each new value turns the right page over (a page curl).
 */

export type GuestLine = { key: string; text: string; row: number; mark?: "underline" | "scribble"; size?: "small" };
export type GuestDoodles = { padlock?: boolean; cup?: boolean; flourish?: boolean; seal?: string };
export type PenTarget = { field: string } | { line: string } | { doodle: "padlock" | "cup" | "flourish" | "seal" | "underline" | "scribble" } | null;

/* doodles, in a 100 x 100 box (stroke-drawn: pathLength 1) */
const PADLOCK = "M30 46 V34 a20 20 0 0 1 40 0 V46 M22 46 H78 V86 H22 Z M50 60 v12";
const CUP = "M24 40 H70 V58 a22 22 0 0 1 -46 0 Z M70 44 h6 a8 8 0 0 1 0 16 h-7 M16 84 H84 M40 30 c-6 -8 6 -12 0 -20 M54 30 c-6 -8 6 -12 0 -20";
const FLOURISH = "M4 30 C 30 8, 52 52, 80 26 S 130 10, 150 30 C 160 40, 140 46, 132 36 C 124 26, 170 18, 196 24";
const SCRIBBLE = "M0 22 L14 6 L22 30 L36 4 L44 32 L58 6 L66 30 L80 4 L88 32 L100 10";

function Glyphs({ text, still }: { text: string; still?: boolean }) {
  return (
    <>
      {[...text].map((ch, i) => (
        <span key={i} className="gb-g" data-still={still || undefined}>
          {ch}
        </span>
      ))}
    </>
  );
}

/** written lines and doodles on the right page (the sequences' own writing) */
export function Writing({ lines, doodles = {}, still }: { lines: GuestLine[]; doodles?: GuestDoodles; still?: boolean }) {
  return (
    <>
      {lines.map((line) => (
        <p key={line.key} className="gb-line" data-line={line.key} data-size={line.size} style={{ ["--row" as string]: line.row }}>
          <span className="gb-text">
            <Glyphs text={line.text} still={still} />
          </span>
          {line.mark === "underline" && <span className="gb-underline" data-doodle="underline" data-testid="gb-underline" />}
          {line.mark === "scribble" && (
            <svg className="gb-mark gb-scribble" viewBox="0 0 100 36" preserveAspectRatio="none" data-doodle="scribble" data-testid="gb-scribble">
              <path d={SCRIBBLE} pathLength={1} />
            </svg>
          )}
        </p>
      ))}
      {doodles.cup && (
        <svg className="gb-doodle gb-cup" viewBox="0 0 100 100" data-doodle="cup" data-testid="gb-cup" aria-hidden="true">
          <path d={CUP} pathLength={1} />
        </svg>
      )}
      {doodles.flourish && (
        <svg className="gb-doodle gb-flourish" viewBox="0 0 200 50" data-doodle="flourish" data-testid="gb-flourish" aria-hidden="true">
          <path d={FLOURISH} pathLength={1} />
        </svg>
      )}
      {doodles.seal && (
        <div className="gb-seal" data-doodle="seal" data-testid="gb-seal">
          <Seal name={doodles.seal} draw={!still} />
        </div>
      )}
    </>
  );
}

export function Padlock() {
  return (
    <svg className="gb-doodle gb-padlock" viewBox="0 0 100 100" data-doodle="padlock" data-testid="gb-padlock" aria-hidden="true">
      <path d={PADLOCK} pathLength={1} />
    </svg>
  );
}

/** a fountain pen, nib down-left (its tip at 4, 96 in a 100 box) */
function Pen() {
  return (
    <svg className="gb-pen-art" viewBox="0 0 100 100" aria-hidden="true">
      <g strokeLinejoin="round" strokeLinecap="round">
        {/* the barrel and the cap band */}
        <path d="M30 58 L78 10 a8 8 0 0 1 12 12 L42 70 Z" fill="#1d3550" stroke="#14273a" strokeWidth="2" />
        <path d="M66 22 L78 34" stroke="#d9c48f" strokeWidth="3" />
        {/* the section and the nib */}
        <path d="M30 58 L42 70 L34 78 L22 66 Z" fill="#14273a" />
        <path d="M22 66 L34 78 L12 90 L4 96 L10 88 Z" fill="#c9b27a" stroke="#14273a" strokeWidth="1.6" />
        <path d="M8 92 L24 76" stroke="#14273a" strokeWidth="1.2" />
      </g>
    </svg>
  );
}

const TIP = { x: 0.04, y: 0.96 };

export function GuestBook({
  left,
  right,
  pen,
  turn = 0,
  shake = 0,
  still,
  page = "left",
  penKey = "",
}: {
  left: ReactNode;
  right: ReactNode;
  pen: PenTarget;
  turn?: number;
  shake?: number;
  /** reduced motion (or someone already signed in): no opening, no pen travel */
  still?: boolean;
  /** phones: the page on show */
  page?: "left" | "right";
  /** anything that should move the pen when it changes (the text being written) */
  penKey?: string;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const penRef = useRef<HTMLDivElement>(null);
  // closed → band (the band slips off) → opening (the cover swings) → open
  const [state, setState] = useState<"closed" | "band" | "opening" | "open">("closed");
  const timers = useRef<number[]>([]);

  const openNow = () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    setState("open");
  };
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still || reduced) {
      timers.current.push(window.setTimeout(() => setState("open"), 0));
    } else {
      timers.current.push(window.setTimeout(() => setState("band"), 500));
      timers.current.push(window.setTimeout(() => setState("opening"), 850));
      timers.current.push(window.setTimeout(() => setState("open"), 1750));
    }
    const list = timers.current;
    return () => list.forEach((id) => window.clearTimeout(id));
  }, [still]);

  /* the pen's nib goes to the end of the writing */
  const target = pen ? ("field" in pen ? `field:${pen.field}` : "line" in pen ? `line:${pen.line}` : pen.doodle) : "";
  useLayoutEffect(() => {
    const stage = stageRef.current;
    const tool = penRef.current;
    if (!stage || !tool) return;
    const s = stage.getBoundingClientRect();
    let x = 0;
    let y = 0;
    let found = false;
    if (target.startsWith("field:")) {
      const input = stage.querySelector<HTMLInputElement>(`input[name="${target.slice(6)}"]`);
      if (input) {
        const r = input.getBoundingClientRect();
        const cs = getComputedStyle(input);
        const ctx = document.createElement("canvas").getContext("2d");
        let width = 0;
        if (ctx) {
          ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
          width = ctx.measureText(input.type === "password" ? "•".repeat(input.value.length) : input.value).width;
        }
        const pad = parseFloat(cs.paddingLeft) || 0;
        x = r.left + pad + Math.min(width, r.width - pad * 2) - s.left;
        y = r.bottom - r.height * 0.28 - s.top;
        found = r.width > 0;
      }
    } else if (target.startsWith("line:")) {
      const line = stage.querySelector(`[data-line="${target.slice(5)}"]`);
      const glyph = line?.querySelector(".gb-g:last-child");
      const el = glyph ?? line;
      if (el) {
        const r = el.getBoundingClientRect();
        x = (glyph ? r.right : r.left) - s.left;
        y = r.top + r.height * 0.8 - s.top;
        found = r.width > 0 || !glyph;
      }
    } else if (target) {
      const el = stage.querySelector(`[data-doodle="${target}"]`);
      if (el) {
        const r = el.getBoundingClientRect();
        x = r.right - s.left;
        y = r.top + r.height * 0.9 - s.top;
        found = true;
      }
    }
    if (!found) {
      // parked in the right page's lower margin
      x = s.width * 0.93;
      y = s.height * 0.9;
    }
    const w = tool.getBoundingClientRect().width || 1;
    tool.style.transform = `translate(${(x - TIP.x * w).toFixed(1)}px, ${(y - TIP.y * w).toFixed(1)}px)`;
    tool.dataset.at = found ? target : "rest";
  }, [target, penKey, turn, page, state]);

  const open = state === "open";
  return (
    <div
      ref={stageRef}
      className="gb-stage"
      data-testid="guestbook"
      data-state={state}
      data-page={page}
      data-still={still || undefined}
      data-shake={shake ? (shake % 2 ? "a" : "b") : undefined}
      onPointerDown={open ? undefined : openNow}
      onFocusCapture={open ? undefined : openNow}
    >
      <div className="gb-book">
        <div className="gb-pages">
          <section className="gb-page gb-page--left" aria-label="Le Bon guest book" data-testid="guestbook-left">
            {left}
          </section>
          <section className="gb-page gb-page--right" data-testid="guestbook-page">
            {right}
            {turn > 0 && !still && <div key={turn} className="gb-leaf" data-testid="gb-leaf" aria-hidden="true" />}
          </section>
          <div className="gb-spine" data-testid="guestbook-spine" aria-hidden="true" />
          {/* phones: the leaf that turns from the title page to the writing page */}
          <div className="gb-phone-leaf" aria-hidden="true" />
        </div>
        <div className="gb-ribbon" data-testid="guestbook-ribbon" aria-hidden="true" />
        {/* the cover: navy linen, Le Bon's logo debossed in pale gold; it swings open on the spine */}
        <div className="gb-cover" data-testid="guestbook-cover" aria-hidden="true">
          <div className="gb-cover-face">
            <span className="gb-cover-logo mark mark-logo" />
          </div>
          <div className="gb-cover-shade" />
        </div>
        <div className="gb-band" data-testid="guestbook-band" aria-hidden="true" />
      </div>
      <div ref={penRef} className="gb-pen" data-testid="gb-pen" data-hidden={still || !open || undefined} aria-hidden="true">
        <Pen />
      </div>
    </div>
  );
}
