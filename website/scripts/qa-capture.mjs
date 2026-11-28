/**
 * QA captures:  node scripts/qa-capture.mjs [baseUrl] [outDir]
 *
 * Into qa/<page>/:
 *   <page>-375.png / -768.png / -1440.png   full page, reduced motion (settled)
 *   key states                              menu search / sort / drawer, book empty / filled / error / confirmed,
 *                                           passport closed / 3 stamps / 8 + ticket …
 *   frames-<name>/                          short frame captures of each signature animation, plus a contact sheet
 */
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const base = process.argv[2] ?? "http://localhost:3210";
const out = path.resolve(process.argv[3] ?? "qa");
const only = process.env.ONLY_PAGES === "1";
const pages = [
  ["home", "/"],
  ["menu", "/menu/"],
  ["book", "/book/"],
  ["passport", "/passport/"],
  ["about", "/about/"],
  ["visit", "/visit/"],
  ["login", "/login/"],
  ["signup", "/signup/"],
  ["account", "/account/"],
  ["book-function", "/book/?type=function"],
  ["book-catering", "/book/?type=catering"],
];
const sizes = [
  [375, 812],
  [768, 1024],
  [1440, 900],
];
const dir = async (...parts) => {
  const full = path.join(out, ...parts);
  await mkdir(full, { recursive: true });
  return full;
};

const browser = await chromium.launch();
const open = async (width, height, { reduced = false, route = "/", clock } = {}) => {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, reducedMotion: reduced ? "reduce" : "no-preference" });
  const page = await context.newPage();
  if (clock) await page.clock.setFixedTime(clock);
  await page.goto(base + route, { waitUntil: "networkidle" });
  return page;
};
const loadImages = (page) =>
  page.evaluate(async () => {
    const images = [...document.images];
    images.forEach((img) => (img.loading = "eager"));
    await Promise.all(images.map((img) => (img.complete ? null : new Promise((done) => ((img.onload = done), (img.onerror = done))))));
    await Promise.all(images.map((img) => img.decode().catch(() => null)));
  });
const walk = (page) =>
  page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 600) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 100));
    }
    window.scrollTo(0, 0);
  });
const scrollTo = (page, y) => page.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), y);
const topOf = (page, selector) => page.locator(selector).first().evaluate((el) => el.getBoundingClientRect().top + window.scrollY);

/** Save frames while `step(i)` advances the animation, then a contact sheet. */
async function frames(page, folder, count, step, interval = 0) {
  const target = await dir(...folder);
  await rm(target, { recursive: true, force: true });
  await mkdir(target, { recursive: true });
  const files = [];
  for (let i = 0; i < count; i++) {
    await step(i);
    if (interval) await page.waitForTimeout(interval);
    const file = path.join(target, `frame-${String(i).padStart(2, "0")}.png`);
    await page.screenshot({ path: file });
    files.push(file);
  }
  const { width, height } = page.viewportSize();
  const w = 360;
  const h = Math.round((w * height) / width);
  const cols = Math.min(6, files.length);
  const tiles = await Promise.all(files.map((file) => sharp(file).resize(w, h).png().toBuffer()));
  await sharp({ create: { width: cols * w, height: Math.ceil(files.length / cols) * h, channels: 3, background: "#ffffff" } })
    .composite(tiles.map((input, i) => ({ input, left: (i % cols) * w, top: Math.floor(i / cols) * h })))
    .png()
    .toFile(path.join(target, "contact-sheet.png"));
}

/** a signed-in demo session, for /account (the page asks to sign in otherwise) */
const SESSION = JSON.stringify({ name: "Rima Haddad", email: "rima@example.com", phone: "0412 345 678" });

/* ── every page at three widths, settled ── */
for (const [width, height] of sizes) {
  for (const [name, route] of pages) {
    const page = await open(width, height, { reduced: true, route });
    if (name === "account") {
      await page.evaluate((session) => localStorage.setItem("lebon.session.v1", session), SESSION);
      await page.reload({ waitUntil: "networkidle" });
    }
    await walk(page);
    await loadImages(page);
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(await dir(name), `${name}-${width}.png`), fullPage: true });
    await page.context().close();
  }
}

if (only) {
  await browser.close();
  console.log(`page captures → ${out}`);
  process.exit(0);
}

/* ── home: the story sentence ── */
{
  const page = await open(1440, 900);
  await page.waitForSelector('[data-testid="home-story"][data-mode="scrub"]');
  await loadImages(page);
  const top = await topOf(page, ".istory");
  await frames(page, ["home", "frames-story"], 12, (i) => scrollTo(page, top - 760 + i * 70), 200);
  await scrollTo(page, top - 120);
  await page.waitForTimeout(700);
  await page.getByTestId("story-pill-cappuccino-chai").hover();
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(await dir("home"), "story-pill-preview-1440.png") });
  await page.context().close();
}

/* ── menu: search, sort, drawer, phone chips and cart bar ── */
{
  const folder = await dir("menu");
  let page = await open(1440, 900, { route: "/menu/?q=egg" });
  await page.locator('[data-testid="menu-explorer"][data-ready]').waitFor();
  await scrollTo(page, 420);
  await loadImages(page);
  await page.screenshot({ path: path.join(folder, "search-egg-1440.png") });
  await page.getByTestId("menu-search").fill("zzz");
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(folder, "search-empty-1440.png") });
  await page.context().close();

  page = await open(1440, 900, { route: "/menu/?sort=price-asc" });
  await page.locator('[data-testid="menu-explorer"][data-ready]').waitFor();
  await scrollTo(page, 420);
  await loadImages(page);
  await page.screenshot({ path: path.join(folder, "sort-price-low-1440.png") });
  await page.context().close();

  page = await open(1440, 900, { route: "/menu/?item=all-day-breakfast--chilli-eggs" });
  await page.getByTestId("item-sheet").waitFor();
  await loadImages(page);
  await page.getByTestId("item-qty-plus").click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(folder, "item-drawer-1440.png") });
  await page.context().close();

  page = await open(375, 812, { route: "/menu/" });
  await page.locator('[data-testid="menu-explorer"][data-ready]').waitFor();
  await page.locator('[data-add="all-day-breakfast--chilli-eggs"]').click();
  await page.locator('[data-add="all-day-breakfast--smashed-avocado"]').click();
  await scrollTo(page, await topOf(page, "#lunch"));
  await loadImages(page);
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(folder, "chips-cart-bar-375.png") });
  await page.locator("#lunch .mrow-open").first().click();
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(folder, "item-sheet-375.png") });
  await page.context().close();
}

/* ── book: empty, filled, error, confirmed; the tent card flipping ── */
{
  const folder = await dir("book");
  const now = new Date(2026, 10, 26, 10, 15);
  let page = await open(1440, 900, { route: "/book/", clock: now });
  await page.locator('[data-testid="booking-form"][data-ready]').waitFor();
  await page.screenshot({ path: path.join(folder, "state-empty-1440.png") });
  await page.getByTestId("booking-submit").click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(folder, "state-error-1440.png") });
  for (let i = 0; i < 4; i++) await page.getByTestId("guests-plus").click();
  await page.waitForTimeout(1100);
  await page.screenshot({ path: path.join(folder, "state-6-guests-1440.png") });
  await page.getByTestId("guests-minus").click();
  await page.getByTestId("token-date").click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(folder, "state-day-picker-1440.png") });
  await page.locator('[data-day="2026-11-28"]').click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(folder, "state-time-picker-1440.png") });
  await page.locator('[data-slot="10:00"]').click();
  await page.getByTestId("token-name").fill("Rima Haddad");
  await page.getByLabel("Phone").fill("0412 345 678");
  await page.getByLabel(/Anything we should know/).fill("High chair, please");
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(folder, "state-filled-1440.png") });
  await page.getByTestId("booking-submit").click();
  await frames(page, ["book", "frames-tent-flip"], 10, () => Promise.resolve(), 150);
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(folder, "state-confirmed-1440.png") });
  await page.context().close();

  page = await open(1440, 900, { route: "/book/", clock: now });
  await page.locator('[data-testid="booking-form"][data-ready]').waitFor();
  await frames(page, ["book", "frames-guests"], 10, () => page.getByTestId("guests-plus").click(), 260);
  await page.context().close();

  page = await open(375, 812, { route: "/book/", clock: now });
  await page.locator('[data-testid="booking-form"][data-ready]').waitFor();
  await page.getByTestId("token-date").click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(folder, "state-day-sheet-375.png") });
  await page.context().close();
}

/* ── passport: closed, 3 stamps, 8 + ticket; cover, stamp and tear animations ── */
{
  const folder = await dir("passport");
  let page = await open(1440, 900, { route: "/passport/" });
  await page.waitForTimeout(2600); // the foil sheen has swept
  await page.screenshot({ path: path.join(folder, "state-closed-1440.png") });
  await page.getByTestId("open-passport").click();
  await frames(page, ["passport", "frames-cover-open"], 10, () => Promise.resolve(), 120);
  await page.getByTestId("holder-input").fill("Rima Haddad");
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(folder, "state-identity-1440.png") });
  await page.getByTestId("add-stamp").click();
  await page.waitForTimeout(950);
  await frames(page, ["passport", "frames-stamp"], 10, () => Promise.resolve(), 100);
  for (let i = 0; i < 2; i++) {
    await page.getByTestId("add-stamp").click();
    await page.waitForTimeout(1100);
  }
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(folder, "state-3-stamps-1440.png") });
  await page.getByTestId("add-stamp").click();
  await page.waitForTimeout(900);
  await frames(page, ["passport", "frames-page-turn"], 10, () => Promise.resolve(), 130);
  for (let i = 0; i < 4; i++) {
    await page.getByTestId("add-stamp").click();
    await page.waitForTimeout(1150);
  }
  await page.waitForTimeout(900);
  await scrollTo(page, 330);
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(folder, "state-8-stamps-ticket-1440.png") });
  await page.getByTestId("redeem").click();
  await frames(page, ["passport", "frames-ticket-tear"], 10, () => Promise.resolve(), 110);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(folder, "state-redeemed-1440.png") });
  await page.context().close();

  page = await open(375, 812, { route: "/passport/" });
  await page.waitForTimeout(2400);
  await page.screenshot({ path: path.join(folder, "state-closed-375.png") });
  await page.getByTestId("load-seven").click();
  await page.waitForTimeout(1300);
  await page.screenshot({ path: path.join(folder, "state-7-stamps-375.png") });
  await page.context().close();
}

/* ── about: the window opening, and the day's sun ── */
{
  const page = await open(1440, 900, { route: "/about/" });
  await page.waitForSelector('[data-testid="about-opening"][data-mode="pinned"]');
  await loadImages(page);
  const distance = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector(".pin-spacer")).paddingBottom));
  // one frame every 100ms while the page scrolls steadily through the pin
  await frames(page, ["about", "frames-window"], 36, (i) => scrollTo(page, (distance * i) / 35), 100);
    await page.context().close();
}

/* ── visit: open / closed, and the route drawing ── */
{
  const folder = await dir("visit");
  for (const [name, iso] of [
    ["open-mon-8am", "2026-11-30T08:00:00+10:30"],
    ["closed-mon-5pm", "2026-11-30T17:00:00+10:30"],
  ]) {
    const page = await open(1440, 900, { route: "/visit/", clock: new Date(iso), reduced: true });
    await page.waitForSelector('[data-testid="visit-status"][data-open]');
    await page.screenshot({ path: path.join(folder, `status-${name}-1440.png`) });
    await page.context().close();
  }
  const page = await open(1440, 900, { route: "/visit/" });
  await loadImages(page);
  await scrollTo(page, (await topOf(page, '[data-testid="visit-map"]')) - 120);
  await frames(page, ["visit", "frames-map"], 12, () => Promise.resolve(), 200);
  await page.getByTestId("map-pin").hover();
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(folder, "map-pin-card-1440.png") });
  await page.context().close();
}

await browser.close();
console.log(`captures → ${out}`);
