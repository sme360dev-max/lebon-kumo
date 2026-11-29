/**
 * The Book page's line-drawn people, props and context lines:  node scripts/build-characters.mjs
 *
 * Sources (Codex, approved by Ben): transparent PNGs, figures facing right, feet on the baseline y = 900.
 *   _reference/book-characters/  round 7: P1 / P2 poses, the chair, the tables, the tent card, the glass
 *   _reference/book-v3/          round 9: new P1 / P2 poses, P3 and S1, the spot-colour props, and the
 *                                context lines (ctx-*: ink only)
 *   _reference/r15/login/        round 15: S1 writing in the guest book (write-stand, write-pause,
 *                                turn-page; feet on y = 963) and a close-up hand with a fountain pen
 *                                (hand-pen: the nib at the bottom left), for /login
 * Each is vectorised here (no tracing tool needed): every pixel is given to the ink or to one of the
 * three spot colours; each colour's outline is traced along the pixel edges, smoothed (Chaikin) and
 * simplified (Douglas-Peucker). A symbol is, bottom to top:
 *   - a silhouette (the drawing and everything it encloses) filled with var(--sil), so a figure hides
 *     what stands behind it when the page sets --sil to the paper colour
 *   - the spot-colour fills, as their own paths, in the exact colours: light blue #A9CCE3, rust #C0643F,
 *     ivory #F7F3EA (grown by a pixel and a half, so they sit under the ink with no seam)
 *   - the ink: one evenodd path, fill="currentColor"
 * All go in one sprite of <symbol>s (public/book/sprite.svg); each one's ink box is printed (the About
 * page's "Our story" row, components/StoryScenes.tsx, is laid out from them). Three drawings are also
 * written to content/ornaments.json, cropped to their ink (the About page's static ornaments).
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const R7 = path.join(root, "_reference", "book-characters");
const V3 = path.join(root, "_reference", "book-v3");
const R15 = path.join(root, "_reference", "r15", "login");
const R16 = path.join(root, "_reference", "r16", "about");
const MIN_AREA = 16; // specks smaller than 4x4px are dropped
const TOLERANCE = 1.1; // Douglas-Peucker, px

const INK = [20, 39, 58];
const SPOTS = [
  { name: "ivory", hex: "#F7F3EA", rgb: [247, 243, 234] },
  { name: "blue", hex: "#A9CCE3", rgb: [169, 204, 227] },
  { name: "rust", hex: "#C0643F", rgb: [192, 100, 63] },
];

/** what goes in the sprite: [id, folder, file, options] */
const r7 = (id) => ({ id, file: path.join(R7, `${id}.png`) });
const v3 = (id, extra = {}) => ({ id, file: path.join(V3, `${id}.png`), ...extra });
const SOURCES = [
  ...["P1", "P2"].flatMap((p) => ["walk-a", "walk-b", "pull-chair", "sit-cup", "sit-eat", "raise-glass", "wait"].map((pose) => r7(`${p}-${pose}`))),
  ...["prop-chair", "prop-round-table", "prop-long-table", "prop-reserved-card", "prop-glass"].map(r7),
  ...["P1", "P2"].flatMap((p) => ["stand-talk", "stand-glass", "clap", "reach-food"].map((pose) => v3(`${p}-${pose}`))),
  v3("P1-toast-speech"),
  ...["walk-a", "walk-b", "pull-chair", "sit-cup", "sit-eat", "raise-glass", "stand-talk", "stand-glass", "clap", "reach-food", "wait"].map((pose) => v3(`P3-${pose}`)),
  ...["walk-a", "walk-b", "carry-cake", "carry-platter", "hand-over-box", "drive"].map((pose) => v3(`S1-${pose}`)),
  ...["long-table-cloth", "cake-candles", "gift-pile", "garland", "cup-blue", "plate-food", "board-full-spot", "kraft-boxes", "van", "house-front", "garden-table"].map((p) => v3(`prop-${p}`)),
  // the café's context lines, with its two pendants lifted out as their own symbols (they sway)
  v3("ctx-cafe", { erase: [[500, 0, 760, 240], [1010, 0, 1260, 240]] }),
  { id: "ctx-pendant-a", file: path.join(V3, "ctx-cafe.png"), keep: [500, 0, 760, 240] },
  { id: "ctx-pendant-b", file: path.join(V3, "ctx-cafe.png"), keep: [1010, 0, 1260, 240] },
  v3("ctx-party"),
  v3("ctx-kitchen"),
  v3("ctx-street"),
  v3("ctx-garden"),
  ...["S1-write-stand", "S1-write-pause", "S1-turn-page", "hand-pen"].map((id) => ({ id, file: path.join(R15, `${id}.png`) })),
  // round 16, the About "Our story" row: a guest sipping, the barista pouring, the counter, the pendant off / lit
  ...["P2-sip-up", "P2-sip-down", "S1-pour-a", "S1-pour-b", "prop-counter-machine", "prop-pendant-straight", "prop-pendant-on"].map((id) => ({ id, file: path.join(R16, `${id}.png`) })),
];
/** drawn inline on the About page (the three static ornaments beside the headings) */
const ORNAMENTS = ["prop-cup-blue", "prop-plate-food", "prop-glass"];

/** every pixel: 0 paper, 1 ink, 2.. a spot colour (the nearest of the palette) */
async function classify({ file, keep, erase }) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;
  const cls = new Uint8Array(W * H);
  const inside = (r, x, y) => x >= r[0] && x < r[2] && y >= r[1] && y < r[3];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (data[i * 4 + 3] <= 110) continue;
      if (keep && !inside(keep, x, y)) continue;
      if (erase && erase.some((r) => inside(r, x, y))) continue;
      const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
      let best = 1, bestD = (r - INK[0]) ** 2 + (g - INK[1]) ** 2 + (b - INK[2]) ** 2;
      SPOTS.forEach((s, k) => {
        const d = (r - s.rgb[0]) ** 2 + (g - s.rgb[1]) ** 2 + (b - s.rgb[2]) ** 2;
        if (d < bestD) {
          bestD = d;
          best = k + 2;
        }
      });
      cls[i] = best;
    }
  return { cls, W, H };
}

/** drop connected regions (8-connected) smaller than `min` */
function despeck(m, W, H, min = MIN_AREA) {
  const seen = new Uint8Array(W * H);
  const stack = [];
  for (let s = 0; s < W * H; s++) {
    if (!m[s] || seen[s]) continue;
    const region = [];
    stack.push(s);
    seen[s] = 1;
    while (stack.length) {
      const p = stack.pop();
      region.push(p);
      const x = p % W, y = (p / W) | 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const q = ny * W + nx;
          if (m[q] && !seen[q]) {
            seen[q] = 1;
            stack.push(q);
          }
        }
    }
    if (region.length < min) for (const p of region) m[p] = 0;
  }
  return m;
}

/** grow a mask by one pixel (4-connected), `times` times, but only into `into` */
function grow(m, W, H, into, times) {
  let cur = m;
  for (let t = 0; t < times; t++) {
    const next = cur.slice();
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (cur[i] || !into[i]) continue;
        if ((x > 0 && cur[i - 1]) || (x < W - 1 && cur[i + 1]) || (y > 0 && cur[i - W]) || (y < H - 1 && cur[i + W])) next[i] = 1;
      }
    cur = next;
  }
  return cur;
}

/** every boundary between a mask and the rest, as closed loops of grid vertices (the mask on the left) */
function trace(m, W, H) {
  const on = (x, y) => x >= 0 && y >= 0 && x < W && y < H && m[y * W + x] === 1;
  const V = W + 1;
  const out = new Map();
  const add = (x0, y0, x1, y1) => {
    const k = y0 * V + x0;
    const list = out.get(k);
    const e = { x0, y0, x1, y1, used: false };
    if (list) list.push(e);
    else out.set(k, [e]);
  };
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (!on(x, y)) continue;
      if (!on(x, y - 1)) add(x, y, x + 1, y);
      if (!on(x + 1, y)) add(x + 1, y, x + 1, y + 1);
      if (!on(x, y + 1)) add(x + 1, y + 1, x, y + 1);
      if (!on(x - 1, y)) add(x, y + 1, x, y);
    }
  const loops = [];
  for (const list of out.values())
    for (const first of list) {
      if (first.used) continue;
      const loop = [];
      let e = first;
      while (e && !e.used) {
        e.used = true;
        loop.push([e.x0, e.y0]);
        const next = (out.get(e.y1 * V + e.x1) ?? []).filter((n) => !n.used);
        if (next.length <= 1) e = next[0];
        else {
          // a saddle: turn right (keeps diagonal pixels apart)
          const dx = e.x1 - e.x0, dy = e.y1 - e.y0;
          e = next.find((n) => n.x1 - n.x0 === -dy && n.y1 - n.y0 === dx) ?? next[0];
        }
      }
      if (loop.length > 3) loops.push(loop);
    }
  return loops;
}

/** one round of Chaikin corner cutting on a closed loop (takes the pixel stairs off) */
function chaikin(pts) {
  const res = [];
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[(i + 1) % pts.length];
    res.push([0.75 * ax + 0.25 * bx, 0.75 * ay + 0.25 * by], [0.25 * ax + 0.75 * bx, 0.25 * ay + 0.75 * by]);
  }
  return res;
}

function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    let best = -1, far = 0;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((bx - ax) * (ay - pts[i][1]) - (ax - pts[i][0]) * (by - ay)) / len;
      if (d > far) {
        far = d;
        best = i;
      }
    }
    if (far > tol && best > 0) {
      keep[best] = 1;
      stack.push([a, best], [best, b]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

/** a closed loop as compact relative path data (1 decimal), moved by (ox, oy) */
function pathData(pts, ox = 0, oy = 0) {
  const r = (v) => Math.round(v * 10) / 10;
  const d = `M${r(pts[0][0] - ox)} ${r(pts[0][1] - oy)}`;
  let [px, py] = [r(pts[0][0]), r(pts[0][1])];
  let line = "l";
  for (let i = 1; i < pts.length; i++) {
    const x = r(pts[i][0]), y = r(pts[i][1]);
    const dx = r(x - px), dy = r(y - py);
    if (dx === 0 && dy === 0) continue;
    const pair = `${dx}${dy < 0 ? "" : " "}${dy}`;
    line += (line === "l" || pair.startsWith("-") ? "" : " ") + pair;
    px = x;
    py = y;
  }
  return d + line + "z";
}

/** a mask and everything it encloses (what is not reachable from the edge) */
function silhouette(m, W, H) {
  const out = new Uint8Array(W * H);
  const stack = [];
  const push = (p) => {
    if (!m[p] && !out[p]) {
      out[p] = 1;
      stack.push(p);
    }
  };
  for (let x = 0; x < W; x++) {
    push(x);
    push((H - 1) * W + x);
  }
  for (let y = 0; y < H; y++) {
    push(y * W);
    push(y * W + W - 1);
  }
  while (stack.length) {
    const p = stack.pop();
    const x = p % W, y = (p / W) | 0;
    if (x > 0) push(p - 1);
    if (x < W - 1) push(p + 1);
    if (y > 0) push(p - W);
    if (y < H - 1) push(p + W);
  }
  const s = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) s[i] = out[i] ? 0 : 1;
  return s;
}

async function vectorise(source) {
  const { cls, W, H } = await classify(source);
  const context = source.id.startsWith("ctx-");
  const any = new Uint8Array(W * H);
  const ink = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    any[i] = cls[i] ? 1 : 0;
    // context lines are ink only
    ink[i] = cls[i] === 1 || (context && cls[i]) ? 1 : 0;
  }
  despeck(ink, W, H);
  const paths = (mask, tol, ox = 0, oy = 0) =>
    trace(mask, W, H)
      .map((loop) => simplify(chaikin(loop), tol))
      .filter((loop) => loop.length > 2)
      .map((loop) => pathData(loop, ox, oy))
      .join("");
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (any[y * W + x]) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  const box = { x0, y0, x1: x1 + 1, y1: y1 + 1 };
  const spotMasks = context
    ? []
    : SPOTS.map((spot, k) => {
        const m = new Uint8Array(W * H);
        let count = 0;
        for (let i = 0; i < W * H; i++)
          if (cls[i] === k + 2) {
            m[i] = 1;
            count++;
          }
        if (count < 40) return null;
        despeck(m, W, H, 24);
        // under the ink by a pixel and a half: no seam between a fill and its outline
        return { spot, mask: grow(m, W, H, ink, 2) };
      }).filter(Boolean);
  const build = (ox, oy) => ({
    sil: context ? "" : paths(silhouette(any, W, H), 1.6, ox, oy),
    fills: spotMasks.map(({ spot, mask }) => ({ color: spot.hex, d: paths(mask, 1.3, ox, oy) })).filter((f) => f.d),
    ink: paths(ink, context ? 1.25 : TOLERANCE, ox, oy),
  });
  return { W, H, box, build };
}

const symbols = [];
const ornaments = {};
let biggest = 0;
for (const source of SOURCES) {
  const { W, H, box, build } = await vectorise(source);
  const { sil, fills, ink } = build(0, 0);
  const sym =
    `<symbol id="${source.id}" viewBox="0 0 ${W} ${H}">` +
    (sil ? `<path style="fill:var(--sil,none)" d="${sil}"/>` : "") +
    fills.map((f) => `<path fill="${f.color}" d="${f.d}"/>`).join("") +
    `<path fill="currentColor" fill-rule="evenodd" d="${ink}"/></symbol>`;
  biggest = Math.max(biggest, sym.length);
  symbols.push(sym);
  if (ORNAMENTS.includes(source.id)) {
    const pad = 4;
    const cropped = build(box.x0 - pad, box.y0 - pad);
    ornaments[source.id] = { width: box.x1 - box.x0 + pad * 2, height: box.y1 - box.y0 + pad * 2, ink: cropped.ink, fills: cropped.fills };
  }
  process.stdout.write(`  ${source.id.padEnd(24)} ${String(W).padStart(4)}x${H}  ${(sym.length / 1024).toFixed(1).padStart(5)} KB  box ${box.x0},${box.y0} - ${box.x1},${box.y1}${fills.length ? "  " + fills.map((f) => f.color).join(" ") : ""}\n`);
}
await mkdir(path.join(root, "public", "book"), { recursive: true });
const sprite = `<svg xmlns="http://www.w3.org/2000/svg">${symbols.join("")}</svg>\n`;
await writeFile(path.join(root, "public", "book", "sprite.svg"), sprite);
await writeFile(path.join(root, "src", "data", "ornaments.json"), JSON.stringify(ornaments, null, 2) + "\n");
console.log(`sprite.svg ${(sprite.length / 1024).toFixed(0)} KB, ${symbols.length} symbols, largest ${(biggest / 1024).toFixed(1)} KB; ornaments.json ${Object.keys(ornaments).length}`);
