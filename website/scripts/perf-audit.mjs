/**
 * Performance audit:  node scripts/perf-audit.mjs <label> [baseUrl]
 *
 * Runs Lighthouse (mobile and desktop) on home, menu, book and about and
 * writes qa/perf/<label>/lighthouse.json (scores and the key metrics) plus the
 * full JSON reports; then records a Chrome performance trace of scrolling the
 * home page (qa/perf/<label>/home-scroll-trace.json) and summarises it: frames,
 * long frames, the longest main-thread tasks and the time spent in layout,
 * style and paint.
 *
 * Lighthouse is run with npx (the lighthouse package) against Playwright's
 * Chromium, on a static export served locally (default http://localhost:4310).
 */
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "@playwright/test";

const label = process.argv[2] ?? "before";
const base = process.argv[3] ?? "http://localhost:4310";
const out = path.resolve("qa", "perf", label);
await mkdir(path.join(out, "reports"), { recursive: true });
const chrome = chromium.executablePath();

const routes = [
  ["home", "/"],
  ["menu", "/menu/"],
  ["book", "/book/"],
  ["about", "/about/"],
  ["visit", "/visit/"],
  ["login", "/login/"],
].filter(([name]) => !process.env.ROUTES || process.env.ROUTES.split(",").includes(name));
const forms = (process.env.FORMS ?? "mobile,desktop").split(",");
const summary = {};
for (const [name, route] of routes) {
  for (const form of forms) {
    const file = path.join(out, "reports", `${name}-${form}.json`);
    const args = [
      "-y",
      "lighthouse@13",
      base + route,
      "--quiet",
      "--output=json",
      `--output-path=${file}`,
      "--only-categories=performance",
      `--chrome-path=${chrome}`,
      "--chrome-flags=--headless=new --no-sandbox",
      ...(form === "desktop" ? ["--preset=desktop"] : []),
    ];
    try {
      execFileSync(process.platform === "win32" ? "npx.cmd" : "npx", args, { stdio: "ignore", shell: process.platform === "win32" });
    } catch {
      /* Lighthouse exits non-zero on Windows when it can't clean up its temp profile; the report is still written */
    }
    const report = JSON.parse(await readFile(file, "utf8"));
    const a = report.audits;
    summary[`${name}-${form}`] = {
      score: Math.round((report.categories.performance.score ?? 0) * 100),
      lcp: Math.round(a["largest-contentful-paint"].numericValue),
      cls: Number(a["cumulative-layout-shift"].numericValue.toFixed(3)),
      tbt: Math.round(a["total-blocking-time"].numericValue),
      fcp: Math.round(a["first-contentful-paint"].numericValue),
      si: Math.round(a["speed-index"].numericValue),
      bytes: Math.round(a["total-byte-weight"].numericValue / 1024),
    };
    console.log(name, form, JSON.stringify(summary[`${name}-${form}`]));
  }
}
await writeFile(path.join(out, "lighthouse.json"), JSON.stringify(summary, null, 2) + "\n");

if (process.env.NO_TRACE) process.exit(0);

/* ── a trace of scrolling the home page (1440 x 900, motion on) ── */
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(base + "/", { waitUntil: "networkidle" });
await page.waitForTimeout(2500);
const traceFile = path.join(out, "home-scroll-trace.json");
await browser.startTracing(page, { path: traceFile, screenshots: false, categories: ["devtools.timeline", "disabled-by-default-devtools.timeline", "disabled-by-default-devtools.timeline.frame", "toplevel", "v8.execute"] });
const frames = await page.evaluate(async () => {
  const times = [];
  let last = performance.now();
  let running = true;
  const tick = (t) => {
    times.push(t - last);
    last = t;
    if (running) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  const total = document.documentElement.scrollHeight - innerHeight;
  // a steady scroll down the whole page in ~6s, like a wheel
  for (let y = 0; y <= total; y += 40) {
    window.scrollTo(0, y);
    await new Promise((r) => setTimeout(r, 16));
  }
  await new Promise((r) => setTimeout(r, 400));
  running = false;
  return times.slice(2);
});
await browser.stopTracing();
await browser.close();

const trace = JSON.parse(await readFile(traceFile, "utf8"));
const events = trace.traceEvents ?? trace;
const sum = (names) => Math.round(events.filter((e) => names.includes(e.name) && e.dur).reduce((s, e) => s + e.dur, 0) / 1000);
const longTasks = events.filter((e) => e.name === "RunTask" && e.dur > 50000).map((e) => Math.round(e.dur / 1000)).sort((a, b) => b - a);
const scroll = {
  frames: frames.length,
  avgFrameMs: Number((frames.reduce((a, b) => a + b, 0) / frames.length).toFixed(1)),
  over33ms: frames.filter((f) => f > 33.4).length,
  over50ms: frames.filter((f) => f > 50).length,
  worstMs: Math.round(Math.max(...frames)),
  longTasks: longTasks.length,
  longestTasksMs: longTasks.slice(0, 5),
  layoutMs: sum(["Layout"]),
  styleMs: sum(["UpdateLayoutTree", "RecalculateStyles"]),
  paintMs: sum(["Paint", "PaintImage", "RasterTask"]),
  scriptMs: sum(["FunctionCall", "EvaluateScript", "TimerFire", "FireAnimationFrame"]),
};
await writeFile(path.join(out, "home-scroll.json"), JSON.stringify(scroll, null, 2) + "\n");
console.log("scroll", JSON.stringify(scroll));
