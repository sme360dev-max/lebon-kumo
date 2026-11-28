import type { ImageAsset } from "@/lib/content";

/**
 * Draws the liquid of the current drink inside the glass, and swirls the next
 * drink in like syrup being poured: the new liquid is revealed through an
 * animated noise mask that starts mid-glass, spreads outwards and twists as it
 * goes. Only the liquid patch is drawn (each patch already carries the liquid
 * mask in its alpha), so nothing outside the liquid can ever change.
 */
export class LiquidSwirl {
  private ctx: CanvasRenderingContext2D;
  private images: HTMLImageElement[];
  private current = 0;
  private raf = 0;
  private load: (index: number) => void = () => {};
  private maskCanvas = document.createElement("canvas");
  private layer = document.createElement("canvas");
  private noise: Float32Array;
  private readonly nw = 72;
  private readonly nh = 140;

  constructor(private canvas: HTMLCanvasElement, patches: ImageAsset[], first = 0) {
    this.ctx = canvas.getContext("2d")!;
    // the first flavour loads straight away; the others wait until the browser is idle
    this.images = patches.map(() => new Image());
    const load = (i: number) => {
      const img = this.images[i];
      if (img.src) return;
      img.decoding = "async";
      img.onload = () => {
        if (i === this.current) this.draw();
        this.waiting.get(i)?.forEach((done) => done());
        this.waiting.delete(i);
      };
      img.src = `${patches[i].file}-${patches[i].widths.at(-1)}.webp`; // WebP keeps the alpha everywhere canvas can draw it
    };
    this.load = load;
    load(first);
    const rest = () => patches.forEach((_, i) => load(i));
    if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(rest, { timeout: 2500 });
    else setTimeout(rest, 1200);
    this.maskCanvas.width = this.nw;
    this.maskCanvas.height = this.nh;
    this.noise = buildNoise(this.nw * 2, this.nh * 2);
    this.resize();
  }

  private waiting = new Map<number, Array<() => void>>();

  /** Whether a drink's liquid has loaded (so a change can show it the moment it starts). */
  isReady(index: number) {
    return this.ready(this.images[index]);
  }

  /** Resolves once a drink's liquid has loaded (or after `timeout` ms, so the hero never stalls). */
  whenReady(index: number, timeout = 4000): Promise<void> {
    this.load(index);
    if (this.isReady(index)) return Promise.resolve();
    return new Promise((resolve) => {
      const list = this.waiting.get(index) ?? [];
      list.push(resolve);
      this.waiting.set(index, list);
      setTimeout(resolve, timeout);
    });
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(r.width * dpr));
    const h = Math.max(1, Math.round(r.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.layer.width = w;
      this.layer.height = h;
    }
    this.draw();
  }

  /** Show a drink straight away (no swirl). */
  show(index: number) {
    cancelAnimationFrame(this.raf);
    this.load(index);
    this.current = index;
    this.canvas.dataset.drink = String(index);
    this.draw();
  }

  private from = 0;

  /**
   * Start swirling the next drink in. The swirl has no clock of its own: the
   * hero's master timeline calls `render(t)` with t going 0 -> 1, so the liquid
   * moves in step with the tiles, the label and the wordmark.
   */
  begin(index: number) {
    cancelAnimationFrame(this.raf);
    this.load(index);
    this.from = this.current;
    this.current = index;
    this.canvas.dataset.drink = String(index);
    this.draw(this.from, 0, 0);
  }

  /** Draw the swirl at progress t (0 -> 1). */
  render(t: number) {
    const p = Math.max(0, Math.min(1, t));
    const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    this.draw(this.from, eased, p);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
  }

  private ready(img: HTMLImageElement | undefined) {
    return Boolean(img && img.complete && img.naturalWidth);
  }

  private draw(from?: number, progress = 1, time = 1) {
    const { ctx, canvas } = this;
    const w = canvas.width, h = canvas.height;
    const next = this.images[this.current];
    const prev = from === undefined ? undefined : this.images[from];
    // which drink the glass mostly shows right now (the label must match it): the new one from halfway
    const shows = progress >= 0.5 && this.ready(next) ? this.current : from !== undefined && this.ready(prev) ? from : this.ready(next) ? this.current : -1;
    canvas.dataset.painted = String(shows);
    if (from === undefined || progress >= 1) {
      // never clear to the photo's own liquid while the next one is still loading
      if (!this.ready(next)) return;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(next, 0, 0, w, h);
      return;
    }
    ctx.clearRect(0, 0, w, h);
    if (this.ready(prev)) ctx.drawImage(prev!, 0, 0, w, h);
    if (!this.ready(next)) return;
    // the reveal mask for this frame, at low resolution, then scaled up smoothly
    const m = this.maskCanvas.getContext("2d")!;
    const data = m.createImageData(this.nw, this.nh);
    const reach = progress * 1.35; // how far the syrup has spread
    const twist = 2.6 * progress + time * 0.6;
    for (let y = 0; y < this.nh; y++) {
      for (let x = 0; x < this.nw; x++) {
        // distance from mid-glass (a little above centre), glass is ~2:1 tall
        const dx = (x / this.nw - 0.5) * 1.0;
        const dy = (y / this.nh - 0.46) * 1.9;
        const r = Math.sqrt(dx * dx + dy * dy);
        // sample the noise along a twisted path: the closer to the centre, the more it turns
        const a = Math.atan2(dy, dx) + twist * (1 - Math.min(1, r));
        const sx = 0.5 + Math.cos(a) * r * 0.5, sy = 0.5 + Math.sin(a) * r * 0.5;
        const n = sample(this.noise, this.nw * 2, this.nh * 2, sx, sy);
        const field = r * 0.85 + n * 0.55;
        const v = Math.max(0, Math.min(1, (reach - field) / 0.16));
        data.data[(y * this.nw + x) * 4 + 3] = Math.round(v * 255);
      }
    }
    m.putImageData(data, 0, 0);
    const l = this.layer.getContext("2d")!;
    l.clearRect(0, 0, w, h);
    l.globalCompositeOperation = "source-over";
    l.drawImage(next, 0, 0, w, h);
    l.globalCompositeOperation = "destination-in";
    l.imageSmoothingEnabled = true;
    l.drawImage(this.maskCanvas, 0, 0, w, h);
    l.globalCompositeOperation = "source-over";
    ctx.drawImage(this.layer, 0, 0);
  }
}

/** Smooth value noise (two octaves), values 0–1. */
function buildNoise(w: number, h: number): Float32Array {
  const out = new Float32Array(w * h);
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const [cell, weight] of [[18, 0.65], [7, 0.35]] as const) {
    const gw = Math.ceil(w / cell) + 2, gh = Math.ceil(h / cell) + 2;
    const grid = Array.from({ length: gw * gh }, rand);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const fx = x / cell, fy = y / cell;
        const ix = Math.floor(fx), iy = Math.floor(fy);
        const tx = fx - ix, ty = fy - iy;
        const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
        const g = (a: number, b: number) => grid[(iy + b) * gw + ix + a];
        const v = g(0, 0) * (1 - sx) * (1 - sy) + g(1, 0) * sx * (1 - sy) + g(0, 1) * (1 - sx) * sy + g(1, 1) * sx * sy;
        out[y * w + x] += v * weight;
      }
    }
  }
  return out;
}

function sample(noise: Float32Array, w: number, h: number, u: number, v: number) {
  const x = Math.max(0, Math.min(w - 1, u * (w - 1)));
  const y = Math.max(0, Math.min(h - 1, v * (h - 1)));
  return noise[Math.round(y) * w + Math.round(x)];
}
