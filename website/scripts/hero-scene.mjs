/**
 * The hero is ONE studio photo (scripts/ai-src/hero-base.png). Every drink
 * variant is the same photo with only the liquid changed:
 *
 *   1. each AI-edited variant (scripts/ai-src/hero-<key>.png) is aligned to the
 *      base (translation search on the backdrop + ice, outside the glass),
 *   2. its exposure is matched to the base on a ring around the liquid,
 *   3. ONLY the liquid-mask area is taken from it; everything else is the base.
 *
 * So outside the liquid mask every variant is pixel-identical to the base. That
 * is verified here (max diff outside the mask must be 0) and written to
 * qa/hero-scene-diff.json.
 *
 * Outputs (scripts/ai-src/hero-out/):
 *   scene.png              the base scene (first drink)
 *   liquid-<key>.png       RGBA patch of the liquid area, cropped to the mask box
 *   liquid-mask.png        the liquid mask (white = liquid), full scene size
 *   glass-front.png        RGBA crop of the glass (+ straw) for tiles to pass behind
 *   scene.json             geometry, in scene pixels
 */
import { mkdir, writeFile, access } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = (...p) => path.join(root, "scripts", "ai-src", ...p);
const out = (...p) => path.join(root, "scripts", "ai-src", "hero-out", ...p);
const exists = (f) => access(f).then(() => true, () => false);

/* ── geometry of the glass in hero-base.png (2720×1536), measured on a grid ── */
export const GEOMETRY = {
  scene: { width: 2720, height: 1536 },
  glass: { left: 1127, right: 1607, top: 386, bottom: 1362 }, // outer silhouette incl. the cut-crystal foot
  rim: { cx: 1367, cy: 420, rx: 242, ry: 34 },
  liquid: { left: 1131, right: 1604, top: 390, bottom: 1350 }, // walls, surface and the cut-crystal foot (all tinted by the drink)
  straw: [ [1563, 96], [1606, 104], [1552, 452], [1520, 446] ], // polygon, stays from the base
  label: { x: 1367, y: 905 }, // where the drink name sits on the glass body
};

const { width: W, height: H } = GEOMETRY.scene;

function inPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Soft liquid mask (0–1), feathered `f` px at the walls and surface. */
function liquidMask(f = 5) {
  const { liquid: L, rim: R } = GEOMETRY;
  const m = new Float32Array(W * H);
  const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
  for (let y = L.top - 2; y <= L.bottom + 2; y++) {
    // the glass tapers ~8px toward the foot
    const taper = ((y - L.top) / (L.bottom - L.top)) * 8;
    const x0 = L.left + taper, x1 = L.right - taper;
    for (let x = Math.floor(x0) - 2; x <= Math.ceil(x1) + 2; x++) {
      // top edge follows the rim ellipse: inside the ellipse or below its centre line
      const ex = (x - R.cx) / (R.rx - 12), ey = (y - R.cy) / (R.ry - 4);
      const insideTop = y >= R.cy || ex * ex + ey * ey <= 1;
      if (!insideTop) continue;
      const d = Math.min(x - x0, x1 - x, L.bottom - y, y >= R.cy ? 1e9 : (1 - Math.sqrt(ex * ex + ey * ey)) * 30);
      let v = smooth(d / f);
      if (inPoly(x, y, GEOMETRY.straw)) v = 0;
      m[y * W + x] = v;
    }
  }
  // keep the straw edge soft too
  return m;
}

/** Glass silhouette (0–1) for the occluder: walls, rim, foot and straw. */
function glassMask() {
  const { glass: G, rim: R } = GEOMETRY;
  const m = new Float32Array(W * H);
  for (let y = 90; y <= G.bottom; y++) {
    for (let x = G.left - 4; x <= G.right + 4; x++) {
      let v = 0;
      const taper = y >= R.cy ? ((y - R.cy) / (G.bottom - R.cy)) * 9 : 0;
      if (y >= R.cy && x >= G.left + taper && x <= G.right - taper) v = 1;
      const ex = (x - R.cx) / (R.rx + 2), ey = (y - R.cy) / (R.ry + 2);
      if (ex * ex + ey * ey <= 1) v = 1;
      if (inPoly(x, y, GEOMETRY.straw)) v = 1;
      m[y * W + x] = v;
    }
  }
  return m;
}

async function rgb(file) {
  const { data, info } = await sharp(file).resize(W, H, { fit: "fill" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  if (info.width !== W || info.height !== H) throw new Error("size");
  return data;
}

/** Best integer shift (dx, dy) of `v` onto `b`, compared outside the glass. */
function align(b, v) {
  const { glass: G } = GEOMETRY;
  const lum = (d, x, y) => {
    const i = (y * W + x) * 3;
    return d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
  };
  const score = (dx, dy, step) => {
    let s = 0;
    for (let y = 60; y < H - 60; y += step) {
      for (let x = 60; x < W - 60; x += step) {
        if (x > G.left - 40 && x < G.right + 40 && y > 60 && y < G.bottom + 40) continue;
        s += Math.abs(lum(b, x, y) - lum(v, x + dx, y + dy));
      }
    }
    return s;
  };
  let best = [0, 0, Infinity];
  for (let dy = -36; dy <= 36; dy += 4) for (let dx = -36; dx <= 36; dx += 4) {
    const s = score(dx, dy, 12);
    if (s < best[2]) best = [dx, dy, s];
  }
  const [cx, cy] = best;
  for (let dy = cy - 4; dy <= cy + 4; dy++) for (let dx = cx - 4; dx <= cx + 4; dx++) {
    const s = score(dx, dy, 6);
    if (s < best[2]) best = [dx, dy, s];
  }
  return { dx: best[0], dy: best[1] };
}

export async function buildHeroScene() {
  await mkdir(out(), { recursive: true });
  const base = await rgb(src("hero-base.png"));
  const mask = liquidMask();
  const glass = glassMask();
  const { liquid: L, glass: G } = GEOMETRY;
  const pad = 4;
  const box = { left: L.left - pad, top: L.top - pad, width: L.right - L.left + pad * 2, height: L.bottom - L.top + pad * 2 };

  await sharp(base, { raw: { width: W, height: H, channels: 3 } }).png().toFile(out("scene.png"));
  const maskBuf = Buffer.alloc(W * H);
  for (let i = 0; i < W * H; i++) maskBuf[i] = Math.round(mask[i] * 255);
  await sharp(maskBuf, { raw: { width: W, height: H, channels: 1 } }).png().toFile(out("liquid-mask.png"));

  // glass occluder: the base's own pixels where the glass is, so it can never halo
  const gBox = { left: G.left - 6, top: 90, width: G.right - G.left + 12, height: G.bottom - 90 + 2 };
  const front = Buffer.alloc(gBox.width * gBox.height * 4);
  for (let y = 0; y < gBox.height; y++) for (let x = 0; x < gBox.width; x++) {
    const sx = x + gBox.left, sy = y + gBox.top, si = sy * W + sx, o = (y * gBox.width + x) * 4;
    front[o] = base[si * 3]; front[o + 1] = base[si * 3 + 1]; front[o + 2] = base[si * 3 + 2];
    front[o + 3] = Math.round(glass[si] * 255);
  }
  await sharp(front, { raw: { width: gBox.width, height: gBox.height, channels: 4 } }).png().toFile(out("glass-front.png"));

  const drinks = ["iced-matcha", "iced-latte", "berry-bliss", "peanut-butter-banana", "minty-matcha", "salted-caramel"];
  const report = {};
  for (const key of drinks) {
    const file = key === "iced-matcha" ? src("hero-base.png") : src(`hero-${key}.png`);
    if (!(await exists(file))) {
      report[key] = "missing";
      continue;
    }
    const v = key === "iced-matcha" ? base : await rgb(file);
    const { dx, dy } = key === "iced-matcha" ? { dx: 0, dy: 0 } : align(base, v);
    // exposure match on a ring just outside the liquid (walls + nearby backdrop)
    const gain = [0, 0, 0], n = [0, 0, 0];
    for (let y = L.top; y < L.bottom; y += 3) {
      for (const x of [L.left - 30, L.left - 20, L.right + 20, L.right + 30]) {
        const bi = (y * W + x) * 3, vi = ((y + dy) * W + x + dx) * 3;
        for (let c = 0; c < 3; c++) { gain[c] += base[bi + c] + 1; n[c] += v[vi + c] + 1; }
      }
    }
    const k = gain.map((g, c) => Math.max(0.85, Math.min(1.15, g / n[c])));
    // composite and build the patch
    const comp = Buffer.from(base);
    const patch = Buffer.alloc(box.width * box.height * 4);
    for (let y = 0; y < box.height; y++) for (let x = 0; x < box.width; x++) {
      const sx = x + box.left, sy = y + box.top, si = sy * W + sx;
      const m = mask[si];
      const vi = ((sy + dy) * W + sx + dx) * 3;
      const o = (y * box.width + x) * 4;
      for (let c = 0; c < 3; c++) {
        const vc = Math.min(255, Math.round(v[vi + c] * k[c]));
        patch[o + c] = vc;
        comp[si * 3 + c] = Math.round(base[si * 3 + c] * (1 - m) + vc * m);
      }
      patch[o + 3] = Math.round(m * 255);
    }
    // verify: outside the mask the composite must equal the base
    let maxOutside = 0;
    for (let i = 0; i < W * H; i++) if (mask[i] === 0) for (let c = 0; c < 3; c++) maxOutside = Math.max(maxOutside, Math.abs(comp[i * 3 + c] - base[i * 3 + c]));
    await sharp(patch, { raw: { width: box.width, height: box.height, channels: 4 } }).png().toFile(out(`liquid-${key}.png`));
    await sharp(comp, { raw: { width: W, height: H, channels: 3 } }).jpeg({ quality: 88 }).toFile(out(`scene-${key}.jpg`));
    report[key] = { shift: [dx, dy], exposure: k.map((g) => +g.toFixed(3)), maxDiffOutsideMask: maxOutside };
    console.log(`  ${key}: shift ${dx},${dy}  gain ${k.map((g) => g.toFixed(2)).join("/")}  max diff outside mask ${maxOutside}`);
  }

  const json = { ...GEOMETRY, liquidBox: box, glassBox: gBox, drinks: report };
  await writeFile(out("scene.json"), JSON.stringify(json, null, 2) + "\n");
  await mkdir(path.join(root, "qa"), { recursive: true });
  await writeFile(path.join(root, "qa", "hero-scene-diff.json"), JSON.stringify(report, null, 2) + "\n");
  return { size: GEOMETRY.scene, glassBox: gBox, liquidBox: box, label: GEOMETRY.label, drinks: report };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  buildHeroScene().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
