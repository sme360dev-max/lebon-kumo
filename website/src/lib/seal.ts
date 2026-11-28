/**
 * The Le Bon Seal: a personal emblem drawn from a member's first + last name (never the email or the
 * password). Pure and deterministic: the same name always gives the same seal.
 *
 * It is Levantine geometry, woven: every band passes over one band and under the next, the way the lines
 * do in carved wood and zellige. A fixed grammar, so every seal is a finished one:
 *   - an outer frame: two rings with a ring of fine dots between them
 *   - always an 8-point star, drawn as strapwork (a band: two parallel lines), interlaced
 *   - only three things vary:
 *       1. the rings that pass under the star's points: 2, 3 or 4
 *       2. the style, one of three:
 *            khatam   the star is the eight-fold khatam ({8/3}): one band whose arms run on through
 *                     each other, over and under, sixteen times
 *            leaf     two interlaced squares, and inside them a rosette of eight pointed leaves, each
 *                     woven through its neighbours
 *            lattice  two interlaced squares, and inside them eight diamonds woven into a lattice
 *       3. the turn of that layer: 0, 11.25 or 22.5 degrees
 *   - one stroke weight (the medallion's ring a little heavier), one colour (the context decides: gold
 *     foil on the cover, navy ink on paper)
 *   - the monogram (the initials) sits in the centre medallion
 * The generic seal (GENERIC) has fixed variables and no monogram: Le Bon's own mark goes in its centre.
 *
 * No imports and only erasable TypeScript, so scripts/seal-sheet.mjs can load this file directly.
 */

export type SealSpec = {
  rings: 2 | 3 | 4;
  petal: "khatam" | "leaf" | "lattice";
  rotation: 0 | 11.25 | 22.5;
  monogram: string;
};
export type SealPath = { id: string; d: string; key: string; weight?: number };

export const GENERIC: SealSpec = { rings: 3, petal: "leaf", rotation: 0, monogram: "" };

/** the seal's drawing box: 200 x 200, centred on (100, 100) */
export const SEAL_BOX = 200;
export const SEAL_STROKE = 2;

const C = 100;
const R_FRAME = [94.5, 84.5];
const R_DOTS = 89.5;
const R_STAR = 76; // the star's points
const BAND = 5.6; // a strapwork band: its two lines are this far apart
const R_MEDALLION = 21.5;
const R_BASE = 27.5; // where the inner layer starts
const R_TIP = 48.5; // where it ends (inside the two squares' inner octagon, at any turn)
const GAP = 2.6; // the break either side of a band that passes over

const STYLES = ["khatam", "leaf", "lattice"] as const;
const TURNS = [0, 11.25, 22.5] as const;

/** first + last name only: trimmed, lower-cased, accents folded, anything that is not a letter dropped */
export function sealKey(name: string): string {
  const words = name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter(Boolean);
  if (words.length === 0) return "";
  return words.length === 1 ? words[0] : `${words[0]} ${words[words.length - 1]}`;
}

/** "Rima El-Haddad" -> "RH"; one name -> one letter; no letters -> "" */
export function sealMonogram(name: string): string {
  const words = name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .split(/[^\p{L}]+/u)
    .filter(Boolean);
  if (words.length === 0) return "";
  const first = [...words[0]][0] ?? "";
  const last = words.length > 1 ? ([...words[words.length - 1]][0] ?? "") : "";
  return (first + last).toUpperCase();
}

/** FNV-1a, 32 bit */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (const char of text) {
    h ^= char.codePointAt(0) ?? 0;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export function sealSpec(name: string): SealSpec {
  const key = sealKey(name);
  if (!key) return GENERIC;
  const h = hash(key);
  return {
    rings: (2 + (h % 3)) as SealSpec["rings"],
    petal: STYLES[Math.floor(h / 3) % 3],
    rotation: TURNS[Math.floor(h / 9) % 3],
    monogram: sealMonogram(name),
  };
}

/* ───────────── geometry ───────────── */

type Pt = [number, number];
const n = (value: number) => (Math.round(value * 100) / 100).toString();
const polar = (radius: number, degrees: number): Pt => {
  const a = (degrees * Math.PI) / 180;
  return [C + radius * Math.sin(a), C - radius * Math.cos(a)];
};
const circle = (radius: number) => `M${n(C)} ${n(C - radius)}A${n(radius)} ${n(radius)} 0 1 1 ${n(C)} ${n(C + radius)}A${n(radius)} ${n(radius)} 0 1 1 ${n(C)} ${n(C - radius)}Z`;

/** a closed curve to weave: a polygon (or a smooth curve, sampled), drawn as one line or as a band */
type Curve = { pts: Pt[]; width: number; radius?: number; /** always passes under the other curves (the rings, under the star) */ under?: boolean; /** its own break at a crossing (fine lines take a finer one) */ gap?: number };
type Crossing = { over?: 0 | 1; sides: [{ curve: number; seg: number; t: number }, { curve: number; seg: number; t: number }]; sin: number; at: Pt };

const ring = (radius: number): Curve => ({ pts: Array.from({ length: 96 }, (_, k) => polar(radius, k * 3.75)), width: 0, radius, under: true });
const polygon = (radius: number, start: number, step: number, count: number, width: number): Curve => ({
  pts: Array.from({ length: count }, (_, k) => polar(radius, start + k * step)),
  width,
});
/** a quadratic curve from a to b, as points (without b) */
const quad = (a: Pt, ctrl: Pt, b: Pt, steps = 7): Pt[] =>
  Array.from({ length: steps }, (_, k) => {
    const t = k / steps;
    return [(1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * ctrl[0] + t * t * b[0], (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * ctrl[1] + t * t * b[1]] as Pt;
  });

/**
 * Weave closed curves: wherever two lines cross, one passes over and the other under, alternating along
 * every curve (a true interlace). A band is drawn as its two edge lines; the curve underneath is broken
 * for the width of the one on top plus a small gap either side.
 */
function weave(curves: Curve[]): string {
  // 1. where the centre lines cross
  const crossings: Crossing[] = [];
  const along: Array<Array<{ c: Crossing; side: 0 | 1; pos: number }>> = curves.map(() => []);
  for (let a = 0; a < curves.length; a++)
    for (let b = a; b < curves.length; b++) {
      const A = curves[a].pts, B = curves[b].pts;
      for (let i = 0; i < A.length; i++) {
        const p = A[i], p2 = A[(i + 1) % A.length];
        const rx = p2[0] - p[0], ry = p2[1] - p[1];
        for (let j = a === b ? i + 2 : 0; j < B.length; j++) {
          if (a === b && i === 0 && j === B.length - 1) continue; // neighbours
          const q = B[j], q2 = B[(j + 1) % B.length];
          const sx = q2[0] - q[0], sy = q2[1] - q[1];
          const den = rx * sy - ry * sx;
          if (Math.abs(den) < 1e-9) continue;
          const t = ((q[0] - p[0]) * sy - (q[1] - p[1]) * sx) / den;
          const u = ((q[0] - p[0]) * ry - (q[1] - p[1]) * rx) / den;
          if (t <= 1e-6 || t >= 1 - 1e-6 || u <= 1e-6 || u >= 1 - 1e-6) continue;
          const c: Crossing = {
            sides: [
              { curve: a, seg: i, t },
              { curve: b, seg: j, t: u },
            ],
            sin: Math.max(0.42, Math.abs(den) / (Math.hypot(rx, ry) * Math.hypot(sx, sy))),
            at: [p[0] + rx * t, p[1] + ry * t],
          };
          crossings.push(c);
          if (Boolean(curves[a].under) !== Boolean(curves[b].under)) {
            // one of them is a ring: it goes under
            c.over = curves[a].under ? 1 : 0;
            if (curves[a].under) along[a].push({ c, side: 0, pos: i + t });
            else along[b].push({ c, side: 1, pos: j + u });
            continue;
          }
          along[a].push({ c, side: 0, pos: i + t });
          along[b].push({ c, side: 1, pos: j + u });
        }
      }
    }
  along.forEach((list) => list.sort((x, y) => x.pos - y.pos));
  // 2. over / under, alternating along every curve (and agreeing where curves meet)
  const done = curves.map(() => false);
  for (let round = 0; round < curves.length; round++) {
    let pick = along.findIndex((list, k) => !done[k] && !curves[k].under && list.some((e) => e.c.over !== undefined));
    if (pick < 0) pick = done.findIndex((d, k) => !d && !curves[k].under);
    if (pick < 0) break;
    done[pick] = true;
    const list = along[pick];
    if (list.length === 0) continue;
    const anchor = Math.max(0, list.findIndex((e) => e.c.over !== undefined));
    const anchorOver = list[anchor].c.over === undefined ? true : list[anchor].c.over === list[anchor].side;
    list.forEach((e, k) => {
      const over = (k - anchor) % 2 === 0 ? anchorOver : !anchorOver;
      if (e.c.over === undefined) e.c.over = over ? e.side : ((1 - e.side) as 0 | 1);
    });
  }
  // 3. draw every line, broken where it passes under
  const parts: string[] = [];
  curves.forEach((curve, ci) => {
    const P = curve.pts;
    const N = P.length;
    const dir = P.map((p, i) => {
      const q = P[(i + 1) % N];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      return [(q[0] - p[0]) / len, (q[1] - p[1]) / len] as Pt;
    });
    const offsets = curve.width ? [curve.width / 2, -curve.width / 2] : [0];
    for (const o of offsets) {
      // the line, moved sideways by o (mitred corners)
      const Q = P.map((p, i) => {
        const d0 = dir[(i - 1 + N) % N], d1 = dir[i];
        const n0: Pt = [-d0[1], d0[0]], n1: Pt = [-d1[1], d1[0]];
        const k = o / (1 + n0[0] * n1[0] + n0[1] * n1[1]);
        return [p[0] + (n0[0] + n1[0]) * k, p[1] + (n0[1] + n1[1]) * k] as Pt;
      });
      const cum = [0];
      for (let i = 0; i < N; i++) cum.push(cum[i] + Math.hypot(Q[(i + 1) % N][0] - Q[i][0], Q[(i + 1) % N][1] - Q[i][1]));
      const total = cum[N];
      // the breaks, as stretches of the line's own length
      const cuts: Array<[number, number]> = [];
      for (const e of along[ci]) {
        if (e.c.over === e.side) continue;
        const me = e.c.sides[e.side];
        const other = curves[e.c.sides[1 - e.side].curve];
        const d = dir[me.seg];
        const x = e.c.at[0] - d[1] * o, y = e.c.at[1] + d[0] * o;
        const s = cum[me.seg] + (x - Q[me.seg][0]) * d[0] + (y - Q[me.seg][1]) * d[1];
        const half = (other.width / 2 + (curve.gap ?? GAP) + SEAL_STROKE / 2) / e.c.sin;
        cuts.push([s - half, s + half]);
      }
      const point = (s: number): Pt => {
        const w = ((s % total) + total) % total;
        let i = 0;
        while (i < N - 1 && cum[i + 1] < w) i++;
        const f = (w - cum[i]) / (cum[i + 1] - cum[i] || 1);
        const a = Q[i], b = Q[(i + 1) % N];
        return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
      };
      const stretch = (from: number, to: number) => {
        if (to - from < 0.8) return;
        if (curve.radius !== undefined) {
          const r = curve.radius + o;
          const a = polar(r, (from / total) * 360), b = polar(r, (to / total) * 360);
          parts.push(`M${n(a[0])} ${n(a[1])}A${n(r)} ${n(r)} 0 ${to - from > total / 2 ? 1 : 0} 1 ${n(b[0])} ${n(b[1])}`);
          return;
        }
        const a = point(from);
        let d = `M${n(a[0])} ${n(a[1])}`;
        // every corner between the two ends
        for (let lap = Math.floor(from / total); lap <= Math.floor(to / total); lap++)
          for (let i = 0; i <= N; i++) {
            const s = lap * total + cum[i];
            if (s > from + 1e-6 && s < to - 1e-6) d += `L${n(Q[i % N][0])} ${n(Q[i % N][1])}`;
          }
        const b = point(to);
        parts.push(`${d}L${n(b[0])} ${n(b[1])}`);
      };
      if (cuts.length === 0) {
        parts.push(curve.radius !== undefined ? circle(curve.radius + o) : `M${Q.map((q) => `${n(q[0])} ${n(q[1])}`).join("L")}Z`);
        continue;
      }
      // merge overlapping breaks, then draw what is left between them (round the loop once)
      const sorted = cuts.map(([a, b]) => (a < 0 ? ([a + total, b + total] as [number, number]) : ([a, b] as [number, number]))).sort((x, y) => x[0] - y[0]);
      const merged: Array<[number, number]> = [];
      for (const cut of sorted) {
        const last = merged[merged.length - 1];
        if (last && cut[0] <= last[1]) last[1] = Math.max(last[1], cut[1]);
        else merged.push([cut[0], cut[1]]);
      }
      merged.forEach((cut, k) => {
        const next = k + 1 < merged.length ? merged[k + 1][0] : merged[0][0] + total;
        stretch(cut[1], next);
      });
    }
  });
  return parts.join("");
}

/** the rings' radii: evenly through the star's points */
const ringRadii = (count: number) => (count === 2 ? [64.5, 71] : count === 3 ? [63.5, 67.75, 72] : [62.6, 66, 69.4, 72.8]);

/** the star and the rings woven through it */
function outer(spec: SealSpec): string {
  const star: Curve[] =
    spec.petal === "khatam"
      ? // the khatam: one band round all eight points, three at a time
        [polygon(R_STAR, spec.rotation, 135, 8, BAND)]
      : // two squares
        [polygon(R_STAR, 0, 90, 4, BAND), polygon(R_STAR, 45, 90, 4, BAND)];
  return weave([...star, ...ringRadii(spec.rings).map(ring)]);
}

/** inside the two squares: eight leaves, or eight diamonds, each one woven through its neighbours */
function inner(spec: SealSpec): string {
  const turn = spec.rotation;
  const mid = (R_BASE + R_TIP) / 2;
  if (spec.petal === "leaf")
    return weave(
      Array.from({ length: 8 }, (_, k) => {
        const a = k * 45 + turn;
        const base = polar(R_BASE, a), tip = polar(R_TIP, a);
        // wide enough to reach across its neighbours: a rosette of overlapping leaves
        return { pts: [...quad(base, polar(mid + 3, a + 47), tip, 9), ...quad(tip, polar(mid + 3, a - 47), base, 9)], width: 0, gap: 1.5 };
      }),
    );
  if (spec.petal === "lattice")
    return weave(
      Array.from({ length: 8 }, (_, k) => {
        const a = k * 45 + turn;
        return { pts: [polar(R_BASE, a), polar(mid + 1, a + 28), polar(R_TIP, a), polar(mid + 1, a - 28)], width: 0, gap: 1.5 };
      }),
    );
  return "";
}

const dots = () =>
  Array.from({ length: 60 }, (_, k) => {
    const p = polar(R_DOTS, k * 6);
    return `M${n(p[0])} ${n(p[1])}h0.01`;
  }).join("");

const cache = new Map<string, SealPath[]>();

/** The seal's lines, as path data, from the outside in. `compact` is the avatar's: the frame and a plain star. */
export function sealPaths(spec: SealSpec, compact = false): SealPath[] {
  const id = `${spec.rings}-${spec.petal}-${spec.rotation}-${compact}`;
  const hit = cache.get(id);
  if (hit) return hit;
  let paths: SealPath[];
  if (compact) {
    const square = (start: number) => `M${[0, 1, 2, 3].map((k) => polar(R_STAR + 6, start + k * 90).map(n).join(" ")).join("L")}Z`;
    paths = [
      { id: "frame", key: "frame", d: circle(R_FRAME[0]) },
      { id: "star", key: "star", d: square(0) + square(45) },
    ];
  } else {
    paths = [
      { id: "frame", key: "frame", d: R_FRAME.map(circle).join("") },
      { id: "dots", key: "dots", d: dots(), weight: 0.8 },
      { id: "star", key: `star-${spec.rings}-${spec.petal === "khatam" ? `k${spec.rotation}` : "s"}`, d: outer(spec) },
      { id: "inner", key: `inner-${spec.petal}-${spec.rotation}`, d: inner(spec) },
      { id: "medallion", key: "medallion", d: circle(R_MEDALLION), weight: 1.6 },
    ].filter((p) => p.d);
  }
  cache.set(id, paths);
  return paths;
}

/** a short signature of a spec (what the drawing depends on) */
export const sealId = (spec: SealSpec) => `${spec.rings}-${spec.petal}-${spec.rotation}-${spec.monogram}`;

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);

/** The whole seal as an SVG string (the same drawing the Seal component makes). */
export function sealSvg(name: string, color = "#14273a", compact = false): string {
  const spec = sealSpec(name);
  const stroke = compact ? SEAL_STROKE * 2.4 : SEAL_STROKE;
  const paths = sealPaths(spec, compact)
    .map((p) => `<path d="${p.d}"${p.weight ? ` stroke-width="${n(stroke * p.weight)}"` : ""}/>`)
    .join("");
  const letters = [...spec.monogram].length;
  const size = compact ? (letters > 1 ? 40 : 52) : letters > 1 ? 16 : 21;
  const mono = spec.monogram
    ? `<text x="100" y="100" dy="0.36em" text-anchor="middle" font-family="Fraunces, Georgia, serif" font-weight="600" font-size="${size}" letter-spacing="0.5" fill="${color}">${escape(spec.monogram)}</text>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SEAL_BOX} ${SEAL_BOX}"><g fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${paths}</g>${mono}</svg>`;
}
