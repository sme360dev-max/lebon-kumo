/**
 * The Book page's painted guests (function and catering):  node scripts/build-guests.mjs
 * (run after scripts/build-book-scenes.mjs)
 *
 * Source: _reference/guests-r19/ (Codex, round 19, painted in the scenes' own style; logged in
 * scripts/ai-manifest.json): 16 adults, P01-P16, each seated (seen from behind), standing and queuing, 900px
 * tall with the feet (or the seat) on the bottom edge; rig.json gives each one's feet x and facing.
 *
 * Function: one guest per chair in the near row (the chair backs face us, so a seated guest is seen from
 * behind, between the chair back and the table); the far chairs stay empty. Then standing guests round the
 * room, sized by depth with their feet on the floor. Two layers cut from the base painting go over them: the
 * tablecloth (with the far chairs) and the near chairs, so whoever is behind them is covered correctly.
 * Catering: the painted hand-over (the barista and the customer taking the box) moves left along the
 * counter and is split in two (the barista behind the platters, the customer in front of them), and the
 * guests queue behind the customer toward the right edge, side on, facing the counter.
 *
 * Writes public/book/guests/ (AVIF + WebP, two widths each) and content/book-guests.json.
 */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(root, "_reference", "guests-r19");
const SCENES = path.join(root, "_reference", "r15", "book");
const OUT = path.join(root, "public", "book", "guests");
const W = 2048;
const H = 1365;
const STAGES = [400, 800, 1200, 1600];
const pct = (v, of) => Number(((v / of) * 100).toFixed(3));
const round = (v) => Number(v.toFixed(2));

/* ── the party room ─────────────────────────────────────────────────────────────────────────────── */
/** a standing adult's height (canvas px) with the feet at y: the room's depth, read off the chairs and the gift table */
const standH = (y) => 1.06 * (360 + 0.605 * (y - 937));
const SEAT_LINE = 1050; // the near chairs' seat, behind their backs
const SEAT_SCALE = 0.316;
const CAKE_X = 1024;
// near-row chairs, nearest the cake first
const CHAIRS = [1018, 765, 1274, 529, 1520];
// standing places: [feet x, feet y, where]
const STANDS = [
  [736, 1090, "behind the table"],
  [1298, 1090, "behind the table"],
  [160, 1320, "front left"],
  [1880, 1320, "front right"],
  [310, 1060, "by the window"],
  [1720, 1080, "by the cake counter"],
  [860, 935, "by the back wall"],
  [1170, 935, "by the back wall"],
  [1765, 965, "by the gift table"],
  [400, 935, "by the window"],
  [600, 930, "by the back wall"],
];
const FUNCTION_ORDER = ["P01", "P02", "P03", "P04", "P05", "P06", "P07", "P08", "P09", "P10", "P11", "P12", "P13", "P14", "P15", "P16"];

/* ── the kitchen ────────────────────────────────────────────────────────────────────────────────── */
const SHIFT = 640; // the hand-over moves this far left along the counter
const SPLIT = 1745; // the barista left of this line, the customer right of it (the box passes between)
const CUSTOMER = { x: 1890 - SHIFT, y: 1315 }; // the customer's feet, after the move
// each one a step further back: a little higher and smaller; with no customer (delivery) the line starts at the counter
const line = (x0, y0) => Array.from({ length: 8 }, (_, k) => ({ x: x0 + k * 90, y: y0 - k * 9, s: 0.86 * 0.972 ** k }));
const QUEUE = line(CUSTOMER.x + 120, CUSTOMER.y - 6);
const DELIVERY_QUEUE = line(CUSTOMER.x, CUSTOMER.y);
const QUEUE_ORDER = ["P03", "P10", "P05", "P12", "P01", "P14", "P07", "P16"];

const rig = Object.fromEntries(JSON.parse(await readFile(path.join(SRC, "rig.json"), "utf8")).map((r) => [r.file.replace(".png", ""), r]));
// seated figures are painted three-quarter from behind, odd numbers turned to the right, even to the left
const facingOf = (id) => {
  const r = rig[id];
  if (r.facing !== "3q-back") return r.facing === "right" ? 1 : -1;
  return Number(id.slice(1, 3)) % 2 ? 1 : -1;
};

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });

const figures = {};
async function figure(id, scales) {
  if (figures[id]) return figures[id];
  const src = path.join(SRC, `${id}.png`);
  const meta = await sharp(src).metadata();
  const widths = scales.map((s) => Math.round(meta.width * s));
  for (const w of widths) {
    const r = sharp(src).resize({ width: w, kernel: "lanczos3" });
    await r.clone().avif({ quality: 60, effort: 6 }).toFile(path.join(OUT, `${id}-${w}.avif`));
    await r.clone().webp({ quality: 82, alphaQuality: 90, effort: 5 }).toFile(path.join(OUT, `${id}-${w}.webp`));
  }
  figures[id] = { file: `/book/guests/${id}`, widths, w: meta.width, h: meta.height, feetX: rig[id].feetX };
  return figures[id];
}

/** a guest's place on the canvas: feet (or seat) at (x, y), scale s, mirrored or not */
function place(fig, x, y, s, mirror) {
  const left = mirror ? x - (fig.w - fig.feetX) * s : x - fig.feetX * s;
  const top = y - fig.h * s;
  return { left: round(left), top: round(top), w: round(fig.w * s), h: round(fig.h * s) };
}

// function: seats first (nearest the cake first), then standing; 16 different people, then each again
// mirrored and in the other pose, never next to their first self
const fn = [];
const slots = [...CHAIRS.map((x) => ({ x, y: SEAT_LINE, pose: "seat", where: "near-row chair" })), ...STANDS.map(([x, y, where]) => ({ x, y, pose: "stand", where }))];
for (const [k, slot] of slots.entries()) {
  let who = FUNCTION_ORDER[k % 16];
  let pose = slot.pose;
  let again = false;
  if (k >= 16) {
    // the person whose first place is farthest from here, in the other pose (only standing reuses: seats are the near row)
    const first = fn.slice(0, 16).filter((g) => g.pose === "seat" || slot.pose === "stand");
    first.sort((a, b) => Math.hypot(b.x - slot.x, b.y - slot.y) - Math.hypot(a.x - slot.x, a.y - slot.y));
    who = first[0].who;
    again = true;
  }
  const id = `${who}-${pose}`;
  const fig = await figure(id, pose === "seat" ? [0.16, 0.32] : [0.27, 0.54]);
  const s = pose === "seat" ? SEAT_SCALE : standH(slot.y) / fig.h;
  const toward = slot.x < CAKE_X ? 1 : -1; // turned into the room, toward the cake
  let mirror = facingOf(id) !== toward;
  if (again) mirror = !mirror;
  fn.push({ who, pose, id, x: slot.x, y: slot.y, s: round(s * 1000) / 1000, mirror, where: slot.where, z: pose === "seat" ? 1200 : Math.round(slot.y), ...place(fig, slot.x, slot.y, s, mirror) });
}

// catering: the queue, front to back (the one in front covers the one behind)
async function queueOf(places) {
  const out = [];
  for (const [k, q] of places.entries()) {
    const id = `${QUEUE_ORDER[k]}-queue`;
    const fig = await figure(id, [0.33, 0.66]);
    out.push({ who: QUEUE_ORDER[k], pose: "queue", id, x: Math.round(q.x), y: Math.round(q.y), s: round(q.s * 1000) / 1000, mirror: false, z: 60 - k, ...place(fig, q.x, q.y, q.s, false) });
  }
  return out;
}
const queue = await queueOf(QUEUE);
const deliveryQueue = await queueOf(DELIVERY_QUEUE);

/* ── layers cut from the paintings ──────────────────────────────────────────────────────────────── */
const layers = {};
async function layer(name, rgba, width, height) {
  // crop to what is painted, export at the stage sizes
  const { data } = { data: rgba };
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (data[(y * width + x) * 4 + 3] > 6) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  const box = { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
  const buffer = await sharp(rgba, { raw: { width, height, channels: 4 } }).extract(box).png().toBuffer();
  const widths = [...new Set(STAGES.map((s) => Math.min(box.width, Math.round((box.width / W) * s))))].filter((w) => w >= 24);
  for (const w of widths) {
    const r = sharp(buffer).resize({ width: w, kernel: "lanczos3" });
    await r.clone().avif({ quality: 60, effort: 6 }).toFile(path.join(OUT, `${name}-${w}.avif`));
    await r.clone().webp({ quality: 84, alphaQuality: 92, effort: 5 }).toFile(path.join(OUT, `${name}-${w}.webp`));
  }
  layers[name] = {
    file: `/book/guests/${name}`,
    widths,
    width: widths.at(-1),
    height: Math.round((widths.at(-1) * box.height) / box.width),
    box: { x: pct(box.left, W), y: pct(box.top, H), w: pct(box.width, W), h: pct(box.height, H) },
    px: box,
  };
  process.stdout.write(`  ${name.padEnd(22)} ${box.width}x${box.height} at ${box.left},${box.top}\n`);
}

// the party room's foreground: the tablecloth (and the far chairs above it), and the near chairs
{
  const { data } = await sharp(path.join(SCENES, "function", "base.png")).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = (x, y) => [data[(y * W + x) * 3], data[(y * W + x) * 3 + 1], data[(y * W + x) * 3 + 2]];
  const dark = ([r, g, b]) => (r + g + b) / 3 < 125 && b - r > -3; // the navy chairs and their legs
  const cloth = ([r, , b]) => r > 192 && r - b > 40;
  const table = Buffer.alloc(W * H * 4);
  const chairs = Buffer.alloc(W * H * 4);
  const put = (buf, x, y) => {
    const [r, g, b] = px(x, y);
    const i = (y * W + x) * 4;
    buf[i] = r;
    buf[i + 1] = g;
    buf[i + 2] = b;
    buf[i + 3] = 255;
  };
  for (let y = 845; y <= 1150; y++) {
    // the cloth's extent on this row (its far edge and the far chairs above it: only cloth or chair counts)
    let a = -1;
    let b = -1;
    for (let x = 340; x <= 1660; x++)
      if (cloth(px(x, y))) {
        if (a < 0) a = x;
        b = x;
      }
    for (let x = 440; x <= 1600; x++) {
      const p = px(x, y);
      const inCloth = y >= 892 && a >= 0 && x >= a && x <= b;
      if (inCloth || (y < 892 && x >= 575 && x <= 1460 && (dark(p) || cloth(p))) || (y < 892 && cloth(p) && (x < 560 || x > 1420) && x < 1580)) put(table, x, y);
    }
    if (y >= 892 && a >= 0) for (let x = a; x <= b; x++) put(table, x, y);
  }
  for (let y = 915; y <= 1240; y++) for (let x = 440; x <= 1600; x++) if (dark(px(x, y))) put(chairs, x, y);
  // soften the cut by a pixel
  const soft = async (buf) => sharp(buf, { raw: { width: W, height: H, channels: 4 } }).blur(0.6).raw().toBuffer();
  await layer("function-fg-table", await soft(table), W, H);
  await layer("function-fg-chairs", await soft(chairs), W, H);
}

// the kitchen's hand-over, moved left and split
{
  const { data } = await sharp(path.join(SCENES, "catering", "handover.png")).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const staff = Buffer.alloc(W * H * 4);
  const guest = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (!data[i + 3]) continue;
      const nx = x - SHIFT;
      if (nx < 0) continue;
      const o = (y * W + nx) * 4;
      const to = x < SPLIT ? staff : guest;
      data.copy(to, o, i, i + 4);
    }
  await layer("catering-handover-staff", staff, W, H);
  await layer("catering-handover-guest", guest, W, H);
}

await writeFile(
  path.join(root, "src", "data", "book-guests.json"),
  JSON.stringify({ canvas: { width: W, height: H }, figures, layers, function: fn, catering: { customer: CUSTOMER, queue, delivery: deliveryQueue } }, null, 2) + "\n",
);
process.stdout.write(`  ${Object.keys(figures).length} figures, ${fn.length} function places, ${queue.length} in the queue\n`);
