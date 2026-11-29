"use client";

import { type CSSProperties, useEffect, useRef } from "react";

/**
 * The About page's "Our story" row: two symmetrical line scenes, one each side of the centred heading and
 * paragraph, in Le Bon's line style (public/book/sprite.svg, the round-7 / v3 drawings and their round-16
 * additions). Each: the wicker pendant hanging straight down, a flat cream cone of light falling straight
 * down from it, and under it
 *   guest    P2 seated at a small round table, sipping (sip-down ↔ sip-up), a steam wisp over the cup
 *   barista  the counter and espresso machine, S1 behind it pouring (pour-a ↔ pour-b), steam at the wand
 * On entering the view (time-based): the cord tugs down and springs back (300ms), the bulb flickers on
 * (two quick blinks, 400ms), the cone fades in from the top (500ms), the figure fades and rises in (500ms);
 * the barista starts 500ms after the guest. Then seamless CSS loops, with random offsets so the two sides
 * never sync. Leaving the view, the light goes off and the figure fades; coming back replays it. Loops are
 * paused off-screen. Reduced motion: the final lit state, still. All the timing is in app/places.css.
 */

const SPRITE = "/book/sprite.svg";
const BASE = 900;
const TOP = 530; // the small table's top (the seated poses sit at 620)
const CHAIR_S = (BASE - 620) / (BASE - 615);
const ROUND_S = (BASE - TOP) / (BASE - 623);
const CREAM = "#FFF3D6";
// the pendant: scaled down and hung with its mouth (y 720 in its tile, centre x 511) at the scene's y 170
const LAMP = { s: 0.55, mouth: 170 };
const lamp = (y: number) => LAMP.mouth + (y - 720) * LAMP.s;

const sym = (id: string, extra: { transform?: string; width?: number; className?: string; clipPath?: string } = {}) => (
  <use href={`${SPRITE}#${id}`} width={extra.width ?? 1024} height={1024} transform={extra.transform} className={extra.className} clipPath={extra.clipPath} />
);

function Pendant({ uid }: { uid: string }) {
  const t = `translate(511 ${LAMP.mouth}) scale(${LAMP.s}) translate(-511 -720)`;
  return (
    <g className="sstory-lamp">
      <defs>
        {/* the pull cord (below the shade's rim, right of the bulb) is drawn on its own, so it can tug */}
        <clipPath id={`${uid}-shade`} clipPathUnits="userSpaceOnUse">
          <path d="M0 0H1024V735H700V1024H0Z" />
        </clipPath>
        <clipPath id={`${uid}-cord`} clipPathUnits="userSpaceOnUse">
          <rect x="700" y="735" width="80" height="290" />
        </clipPath>
      </defs>
      <g transform={t}>
        {sym("prop-pendant-straight", { className: "sstory-off", clipPath: `url(#${uid}-shade)` })}
        {sym("prop-pendant-on", { className: "sstory-on", clipPath: `url(#${uid}-shade)` })}
        <g className="sstory-cord">{sym("prop-pendant-straight", { clipPath: `url(#${uid}-cord)` })}</g>
      </g>
    </g>
  );
}

/** a cone of light from the shade's mouth straight down to the floor: flat cream with feathered sides */
function Cone({ uid }: { uid: string }) {
  const top = lamp(722);
  const half = (777 - 245) * LAMP.s * 0.5 * 0.92;
  return (
    <>
      <defs>
        <linearGradient id={`${uid}-cone`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor={CREAM} stopOpacity="0" />
          <stop offset="0.18" stopColor={CREAM} stopOpacity="1" />
          <stop offset="0.82" stopColor={CREAM} stopOpacity="1" />
          <stop offset="1" stopColor={CREAM} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon className="sstory-cone" points={`${511 - half},${top} ${511 + half},${top} ${511 + 330},${BASE} ${511 - 330},${BASE}`} fill={`url(#${uid}-cone)`} />
    </>
  );
}

/** three wisps of steam over (x, y), each drawn up and faded in turn */
function Steam({ x, y, className = "" }: { x: number; y: number; className?: string }) {
  return (
    <g className={`sstory-steam ${className}`} fill="none" stroke="currentColor" strokeWidth={5} strokeLinecap="round">
      {[-22, 0, 22].map((dx, i) => (
        <path key={dx} d={`M${x + dx} ${y} c-12 -18 12 -34 0 -52 s12 -34 0 -52`} pathLength={1} style={{ ["--i" as string]: i } as CSSProperties} />
      ))}
    </g>
  );
}

const GUEST_X = -145; // the seated guest's tile: the guest and the table are centred under the lamp
function Guest({ uid }: { uid: string }) {
  const cx = GUEST_X + 679;
  return (
    <>
      <Cone uid={uid} />
      <g className="sstory-figure">
        <g transform={`translate(${GUEST_X} 0)`}>{sym("prop-chair", { transform: `translate(485 ${BASE}) scale(${CHAIR_S}) translate(-485 ${-BASE})` })}</g>
        {sym("prop-round-table", { transform: `translate(${cx - 513} 0) translate(513 ${BASE}) scale(${ROUND_S}) translate(-513 ${-BASE})` })}
        <g transform={`translate(${GUEST_X} 0)`}>
          <g className="sstory-pose sstory-pose--a">{sym("P2-sip-down")}</g>
          <g className="sstory-pose sstory-pose--b">
            {sym("P2-sip-up")}
            {/* the saucer waits on the table while the cup is raised */}
            <ellipse cx={650} cy={514} rx={38} ry={7} fill="none" stroke="currentColor" strokeWidth={5} />
          </g>
        </g>
        <Steam x={GUEST_X + 650} y={452} />
      </g>
      <Pendant uid={uid} />
    </>
  );
}

const COUNTER_X = -256; // the counter (1536 wide, centre 767) centred under the lamp
const BARISTA_X = 113;
function Barista({ uid }: { uid: string }) {
  return (
    <>
      <Cone uid={uid} />
      <g className="sstory-figure">
        <g transform={`translate(${BARISTA_X} 0)`}>
          <g className="sstory-pose sstory-pose--a">{sym("S1-pour-a")}</g>
          <g className="sstory-pose sstory-pose--b">{sym("S1-pour-b")}</g>
        </g>
        {sym("prop-counter-machine", { width: 1536, transform: `translate(${COUNTER_X} 0)` })}
        <Steam x={COUNTER_X + 372} y={600} className="sstory-steam--wand" />
      </g>
      <Pendant uid={uid} />
    </>
  );
}

export function StoryScenes() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const scenes = [...root.querySelectorAll<SVGSVGElement>(".sstory")];
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      scenes.forEach((s) => (s.dataset.state = "still"));
      return;
    }
    // random loop offsets, so the guest and the barista never move together
    scenes.forEach((s) => {
      s.style.setProperty("--loop", `${(-Math.random() * 3).toFixed(2)}s`);
      s.style.setProperty("--steam", `${(-Math.random() * 4).toFixed(2)}s`);
    });
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const s = entry.target as SVGSVGElement;
          s.dataset.state = entry.isIntersecting ? "on" : "off";
        }
      },
      { threshold: 0.35 },
    );
    scenes.forEach((s) => {
      s.dataset.state = "off";
      io.observe(s);
    });
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className="sstory-row" aria-hidden="true">
      <svg className="sstory sstory--guest" viewBox="0 -60 1022 980" data-testid="story-scene" data-scene="guest" data-state="still">
        <Guest uid="sg" />
      </svg>
      <svg className="sstory sstory--barista" viewBox="0 -60 1022 980" data-testid="story-scene" data-scene="barista" data-state="still">
        <Barista uid="sb" />
      </svg>
    </div>
  );
}
