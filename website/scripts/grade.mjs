/**
 * One photo grade for the whole site, plus the hero's photographic tools.
 *
 * Every food, drink and place image passes through `grade()` so Uber Eats,
 * Google and generated images read as one photographer and one shoot:
 *   - a gentle warm tone
 *   - slightly lifted blacks
 *   - a soft highlight roll-off
 *   - saturation pulled toward one shared level
 *   - light, seeded film grain
 *
 * All functions take and return { data, width, height } raw RGBA buffers.
 */
import sharp from "sharp";

export async function toRaw(input) {
  const { data, info } = await input.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: Buffer.from(data), width: info.width, height: info.height };
}

export const fromRaw = ({ data, width, height }) => sharp(data, { raw: { width, height, channels: 4 } });

/** Deterministic noise so rebuilding the images never changes them. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function gauss(rand) {
  // sum of uniforms: cheap, bounded, close enough to gaussian for grain
  return (rand() + rand() + rand() + rand() - 2) * 0.866;
}
const hash = (s) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

const LIFT = 0.035; // blacks never go below ~9/255
const KNEE = 0.78; // highlights start rolling off here
const CEIL = 0.965; // and top out just under white
const TARGET_CHROMA = 0.2;

function tone(v) {
  let y = LIFT + v * (1 - LIFT);
  if (y > KNEE) {
    const span = CEIL - KNEE;
    const k = 1.7;
    y = KNEE + (span * (1 - Math.exp((-(y - KNEE) / (1 - KNEE)) * k))) / (1 - Math.exp(-k));
  }
  return y;
}
const LUT = Float32Array.from({ length: 1024 }, (_, i) => tone(i / 1023));
const curve = (v) => LUT[Math.max(0, Math.min(1023, Math.round(v * 1023)))];

/**
 * The house grade. `grain` is the grain strength (0 = none), `warmth` scales
 * the warm shift, `tint` optionally pulls the image toward a scene colour.
 */
export function grade(img, { seed = "x", grain = 0.016, warmth = 1, tint = null, tintAmount = 0 } = {}) {
  const { data, width, height } = img;
  // measure mean chroma of visible pixels to match saturation across sources
  let sum = 0;
  let n = 0;
  for (let i = 0; i < data.length; i += 16) {
    if (data[i + 3] < 128) continue;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    sum += (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
    n++;
  }
  const chroma = n ? sum / n : TARGET_CHROMA;
  const sat = Math.max(0.8, Math.min(1.14, TARGET_CHROMA / Math.max(chroma, 0.01)));
  const rand = rng(hash(seed));
  const tr = tint ? parseInt(tint.slice(1, 3), 16) / 255 : 0;
  const tg = tint ? parseInt(tint.slice(3, 5), 16) / 255 : 0;
  const tb = tint ? parseInt(tint.slice(5, 7), 16) / 255 : 0;

  const out = Buffer.from(data);
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    let r = data[i] / 255;
    let g = data[i + 1] / 255;
    let b = data[i + 2] / 255;
    // warm
    r *= 1 + 0.032 * warmth;
    g *= 1 + 0.006 * warmth;
    b *= 1 - 0.05 * warmth;
    // saturation toward the shared level
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    r = l + (r - l) * sat;
    g = l + (g - l) * sat;
    b = l + (b - l) * sat;
    // scene light colour (soft-light style pull, keeps luminance)
    if (tint && tintAmount) {
      r += (r * (tr * 2) - r) * tintAmount * 0.5;
      g += (g * (tg * 2) - g) * tintAmount * 0.5;
      b += (b * (tb * 2) - b) * tintAmount * 0.5;
    }
    r = curve(r);
    g = curve(g);
    b = curve(b);
    if (grain) {
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const amt = grain * (1 - Math.abs(2 * lum - 1) * 0.55); // grain lives in the mid-tones
      const e = gauss(rand) * amt;
      r += e;
      g += e;
      b += e;
    }
    out[i] = Math.max(0, Math.min(255, Math.round(r * 255)));
    out[i + 1] = Math.max(0, Math.min(255, Math.round(g * 255)));
    out[i + 2] = Math.max(0, Math.min(255, Math.round(b * 255)));
  }
  return { data: out, width, height };
}

/**
 * Make a glass cut-out solid: background removal leaves the glass partly
 * see-through, so whatever passes behind it (tiles) would show. Every pixel
 * inside the silhouette becomes fully opaque; only a 1–2px edge stays soft.
 */
export function solidify(img) {
  const { data, width, height } = img;
  const n = width * height;
  const inside = new Uint8Array(n);
  for (let p = 0; p < n; p++) inside[p] = data[p * 4 + 3] > 24 ? 1 : 0;
  // flood the outside from the border; any transparent pocket not reached is a hole
  const outside = new Uint8Array(n);
  const stack = [];
  const push = (p) => {
    if (!outside[p] && !inside[p]) {
      outside[p] = 1;
      stack.push(p);
    }
  };
  for (let x = 0; x < width; x++) {
    push(x);
    push((height - 1) * width + x);
  }
  for (let y = 0; y < height; y++) {
    push(y * width);
    push(y * width + width - 1);
  }
  while (stack.length) {
    const p = stack.pop();
    const x = p % width;
    if (x > 0) push(p - 1);
    if (x < width - 1) push(p + 1);
    if (p >= width) push(p - width);
    if (p < n - width) push(p + width);
  }
  // distance (in px, capped) from the outside, for a soft 2px edge
  const out = Buffer.from(data);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = y * width + x;
      if (outside[p]) continue;
      let near = 3;
      for (let dy = -2; dy <= 2 && near > 1; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= width || yy >= height || outside[yy * width + xx]) {
            near = Math.min(near, Math.max(Math.abs(dx), Math.abs(dy)));
          }
        }
      }
      const edge = near >= 3 ? 255 : near === 2 ? 235 : 170;
      out[p * 4 + 3] = Math.max(data[p * 4 + 3], edge);
    }
  }
  return { data: out, width, height };
}

/**
 * Light a cut-out for the hero scene: a rim of light on the edge facing the
 * key light (upper left), and ambient occlusion darkening toward the base
 * where it meets the mound.
 */
export function rimAndOcclusion(img, { rim = 0.42, rimColour = [255, 244, 226], offset = 7, ao = 0.42, aoFrom = 0.7 } = {}) {
  const { data, width, height } = img;
  const a = (x, y) => (x < 0 || y < 0 || x >= width || y >= height ? 0 : data[(y * width + x) * 4 + 3] / 255);
  // edge facing the light: opaque here, transparent a few px toward the light
  const edge = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      edge[y * width + x] = a(x, y) * (1 - a(x - offset, y - Math.round(offset * 0.5)));
    }
  }
  // soften the rim (separable box blur, radius 4)
  const blur = (src, r) => {
    const tmp = new Float32Array(src.length);
    const dst = new Float32Array(src.length);
    for (let y = 0; y < height; y++) {
      let acc = 0;
      for (let x = -r; x <= r; x++) acc += src[y * width + Math.max(0, Math.min(width - 1, x))];
      for (let x = 0; x < width; x++) {
        tmp[y * width + x] = acc / (2 * r + 1);
        acc += src[y * width + Math.min(width - 1, x + r + 1)] - src[y * width + Math.max(0, x - r)];
      }
    }
    for (let x = 0; x < width; x++) {
      let acc = 0;
      for (let y = -r; y <= r; y++) acc += tmp[Math.max(0, Math.min(height - 1, y)) * width + x];
      for (let y = 0; y < height; y++) {
        dst[y * width + x] = acc / (2 * r + 1);
        acc += tmp[Math.min(height - 1, y + r + 1) * width + x] - tmp[Math.max(0, y - r) * width + x];
      }
    }
    return dst;
  };
  const soft = blur(edge, 4);
  const out = Buffer.from(data);
  const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
  for (let y = 0; y < height; y++) {
    const occl = 1 - ao * smooth((y / height - aoFrom) / (1 - aoFrom));
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (!data[i + 3]) continue;
      const k = Math.min(1, soft[y * width + x] * 2.2) * rim * (data[i + 3] / 255);
      for (let c = 0; c < 3; c++) {
        let v = data[i + c] * occl;
        v = v + (rimColour[c] - v) * k; // screen-like lift toward the light colour
        out[i + c] = Math.max(0, Math.min(255, Math.round(v)));
      }
    }
  }
  return { data: out, width, height };
}

/**
 * Flatten a heap so a glass can stand on it: cut away everything above the row
 * where the heap is `ratio` of the image wide, with a feathered edge. Returns
 * the cropped heap.
 */
export function plateau(img, ratio = 0.32, feather = 10) {
  const { data, width, height } = img;
  let cut = 0;
  for (let y = 0; y < height; y++) {
    let x0 = -1, x1 = -1;
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 128) {
        if (x0 < 0) x0 = x;
        x1 = x;
      }
    }
    if (x0 >= 0 && (x1 - x0) / width >= ratio) {
      cut = y;
      break;
    }
  }
  const top = Math.max(0, cut - 2);
  const h = height - top;
  const out = Buffer.alloc(width * h * 4);
  data.copy(out, 0, top * width * 4);
  // The top edge is not a ruler line: a soft dome (highest where the glass
  // stands) plus an uneven, heap-like wobble, feathered so it reads as a pile.
  const rand = rng(hash(`plateau-${width}-${height}`));
  const knots = Array.from({ length: 48 }, () => rand());
  const wobble = (x) => {
    const t = (x / width) * (knots.length - 1);
    const i = Math.floor(t);
    const f = t - i;
    const s = f * f * (3 - 2 * f);
    return knots[i] + (knots[Math.min(knots.length - 1, i + 1)] - knots[i]) * s;
  };
  const cx = width / 2;
  const dome = h * 0.05;
  const amp = h * 0.02;
  for (let x = 0; x < width; x++) {
    const d = Math.min(1, Math.abs(x - cx) / (width * 0.2));
    const edge = dome * d * d + amp * wobble(x) + amp * 0.35 * Math.sin(x * 0.09) * rand();
    for (let y = 0; y < Math.min(h, edge + feather + 2); y++) {
      const k = Math.max(0, Math.min(1, (y - edge) / feather));
      const i = (y * width + x) * 4 + 3;
      out[i] = Math.round(out[i] * k * k * (3 - 2 * k));
    }
  }
  return { data: out, width, height: h, cut: top };
}

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

/**
 * A photographic backdrop: a real Le Bon photo, blurred far out of focus,
 * re-lit by one soft studio light from the upper left and graded into the
 * scene's colours, with a heavy vignette. Grain is added live in CSS.
 */
export async function backdrop(file, field, { width = 1600, height = 1000, blur = 72, light = [0.46, 0.3], seed = "bd" } = {}) {
  const base = await sharp(file)
    .resize(width, height, { fit: "cover", position: "attention" })
    .blur(blur)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { data } = base;
  // luminance range for normalising the photo's structure
  const lums = [];
  for (let i = 0; i < data.length; i += 4 * 17) lums.push((0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255);
  lums.sort((p, q) => p - q);
  const lo = lums[Math.floor(lums.length * 0.04)];
  const hi = lums[Math.floor(lums.length * 0.96)];
  const L = hex(field.lo), B = hex(field.base), H = hex(field.hi);
  const out = Buffer.alloc(width * height * 4);
  const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
  const rand = rng(hash(seed));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const nx = x / width, ny = y / height;
      const lum = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
      const structure = Math.max(0, Math.min(1, (lum - lo) / Math.max(0.05, hi - lo)));
      // one soft key light, upper left of centre
      const dx = (nx - light[0]) / 0.5, dy = (ny - light[1]) / 0.62;
      const glow = Math.exp(-(dx * dx + dy * dy) * 1.25);
      let t = 0.12 + 0.2 * structure + 0.6 * glow;
      // vignette, heavier at the bottom corners
      const vx = (nx - 0.5) / 0.62, vy = (ny - 0.44) / 0.7;
      const v = 1 - 0.7 * smooth((Math.sqrt(vx * vx + vy * vy) - 0.5) / 0.75);
      t = Math.max(0, Math.min(1.15, t));
      const col = [0, 1, 2].map((c) =>
        t < 0.55 ? L[c] + (B[c] - L[c]) * (t / 0.55) : B[c] + (H[c] - B[c]) * Math.min(1, (t - 0.55) / 0.5),
      );
      // keep a trace of the photo's own colour so it never reads as a flat gradient
      const own = [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255];
      for (let c = 0; c < 3; c++) {
        const mixed = col[c] * 0.9 + own[c] * col[c] * 0.18;
        out[i + c] = Math.max(0, Math.min(255, Math.round((mixed * v + gauss(rand) * 0.004) * 255)));
      }
      out[i + 3] = 255;
    }
  }
  return { data: out, width, height };
}

/**
 * Keep only the subject in the middle of a cut-out crop: connected pieces of
 * alpha whose centre falls in the central part of the crop (neighbouring
 * ingredients that leak into the square are dropped).
 */
export function isolateCentre(img, keepCentre = 0.36) {
  const { data, width, height } = img;
  const n = width * height;
  const label = new Int32Array(n).fill(-1);
  const comps = [];
  for (let p = 0; p < n; p++) {
    if (label[p] !== -1 || data[p * 4 + 3] < 40) continue;
    const id = comps.length;
    const stack = [p];
    label[p] = id;
    let area = 0, sx = 0, sy = 0;
    while (stack.length) {
      const q = stack.pop();
      const x = q % width, y = (q - x) / width;
      area++; sx += x; sy += y;
      for (const r of [q - 1, q + 1, q - width, q + width]) {
        if (r < 0 || r >= n || label[r] !== -1 || data[r * 4 + 3] < 40) continue;
        if ((r === q - 1 && x === 0) || (r === q + 1 && x === width - 1)) continue;
        label[r] = id;
        stack.push(r);
      }
    }
    comps.push({ area, cx: sx / area / width, cy: sy / area / height });
  }
  const central = comps.map((c, i) => ({ ...c, i })).filter((c) => Math.abs(c.cx - 0.5) < keepCentre && Math.abs(c.cy - 0.5) < keepCentre);
  const biggest = Math.max(1, ...central.map((c) => c.area));
  const keep = new Set(central.filter((c) => c.area >= biggest * 0.004).map((c) => c.i));
  const out = Buffer.from(data);
  for (let p = 0; p < n; p++) {
    // faint fringe pixels below the threshold follow their nearest kept neighbour
    if (label[p] === -1) {
      if (data[p * 4 + 3] === 0) continue;
      const x = p % width;
      const near = [p - 1, p + 1, p - width, p + width, p - 2, p + 2, p - 2 * width, p + 2 * width].some(
        (r) => r >= 0 && r < n && Math.abs((r % width) - x) <= 2 && keep.has(label[r]),
      );
      if (!near) out[p * 4 + 3] = 0;
    } else if (!keep.has(label[p])) out[p * 4 + 3] = 0;
  }
  return { data: out, width, height };
}

/**
 * Clean a cut-out edge so it never shows a light halo on any background:
 *  - decontaminate: edge pixels take the colour of the solid interior next to them
 *  - erode the alpha by ~1.5px
 *  - feather it by ~0.5px
 */
export function defringe(img, { erode = 1.5, feather = 0.5 } = {}) {
  const { data, width, height } = img;
  const n = width * height;
  const a = new Float32Array(n);
  for (let p = 0; p < n; p++) a[p] = data[p * 4 + 3] / 255;
  const out = Buffer.from(data);
  // 1. colour decontamination from solid neighbours (radius 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = y * width + x;
      if (a[p] === 0 || a[p] > 0.98) continue;
      let r = 0, g = 0, b = 0, w = 0;
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= width || yy >= height) continue;
        const q = yy * width + xx;
        if (a[q] < 0.98) continue;
        const k = 1 / (1 + dx * dx + dy * dy);
        r += data[q * 4] * k; g += data[q * 4 + 1] * k; b += data[q * 4 + 2] * k; w += k;
      }
      if (w) {
        out[p * 4] = Math.round(r / w);
        out[p * 4 + 1] = Math.round(g / w);
        out[p * 4 + 2] = Math.round(b / w);
      }
    }
  }
  // 2. erode: whole-pixel min filter, then a fractional step
  const minPass = (src) => {
    const dst = new Float32Array(n);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      let m = src[y * width + x];
      if (x > 0) m = Math.min(m, src[y * width + x - 1]);
      if (x < width - 1) m = Math.min(m, src[y * width + x + 1]);
      if (y > 0) m = Math.min(m, src[(y - 1) * width + x]);
      if (y < height - 1) m = Math.min(m, src[(y + 1) * width + x]);
      dst[y * width + x] = m;
    }
    return dst;
  };
  let e = a;
  for (let i = 0; i < Math.floor(erode); i++) e = minPass(e);
  const frac = erode - Math.floor(erode);
  if (frac) {
    const m = minPass(e);
    e = e.map((v, i) => v + (m[i] - v) * frac);
  }
  // 3. feather: a light 3x3 blur weighted by `feather`
  const f = new Float32Array(n);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let s = 0, c = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= width || yy >= height) continue;
      const k = dx === 0 && dy === 0 ? 1 : feather * (dx && dy ? 0.5 : 1);
      s += e[yy * width + xx] * k; c += k;
    }
    f[y * width + x] = s / c;
  }
  for (let p = 0; p < n; p++) out[p * 4 + 3] = Math.round(Math.min(e[p], f[p]) * 255);
  return { data: out, width, height };
}

/**
 * Centre a cleaned cut-out on a cream tile (Kumo style) with one soft shadow
 * falling down-right, as from the scene's light. Returns an opaque square.
 */
export async function onCream(img, size = 360, { cream = "#f4f1ea", fill = 0.66 } = {}) {
  const trimmed = await fromRaw(img).trim({ threshold: 1 }).png().toBuffer();
  const meta = await sharp(trimmed).metadata();
  const scale = (size * fill) / Math.max(meta.width, meta.height);
  const w = Math.max(1, Math.round(meta.width * scale)), h = Math.max(1, Math.round(meta.height * scale));
  const subject = await sharp(trimmed).resize(w, h, { kernel: "lanczos3" }).png().toBuffer();
  const left = Math.round((size - w) / 2), top = Math.round((size - h) / 2 - size * 0.01);
  // shadow: the subject's alpha, darkened, blurred and nudged down-right
  const shadowAlpha = await sharp(subject).extractChannel("alpha").blur(size * 0.03).linear(0.3, 0).toBuffer();
  const shadow = await sharp({ create: { width: w, height: h, channels: 3, background: "#4a3f33" } })
    .joinChannel(shadowAlpha)
    .png()
    .toBuffer();
  return sharp({ create: { width: size, height: size, channels: 3, background: cream } })
    .composite([
      { input: shadow, left: left + Math.round(size * 0.018), top: top + Math.round(size * 0.03) },
      { input: subject, left, top },
    ])
    .flatten({ background: cream });
}
