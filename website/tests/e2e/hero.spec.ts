import { type Page, expect, test } from "@playwright/test";
import site from "../../src/data/site.json";

const hero = '[data-testid="hero"]';
const card = '[data-testid="hero-card"]';

/** The colour of the liquid currently in the glass. */
const liquidColour = (page: Page) => page.getByTestId("hero-liquid").getAttribute("data-colour");

test.describe("hero: one photo, the liquid swirls", () => {
  test("the loop runs: panel, intro, then the next drink swirls in", async ({ page }) => {
    await page.goto("/");
    await page.waitForSelector(`${card}[data-ready]`);
    await expect(page.locator(card)).toHaveAttribute("data-phase", "intro");
    await expect(page.locator(card)).toHaveAttribute("data-autoplay", "on");
    await expect(page.locator(hero)).toHaveAttribute("data-active", "0");
    const before = await liquidColour(page);

    await expect(page.locator(card)).toHaveAttribute("data-phase", "idle", { timeout: 5000 });
    await expect(page.getByTestId("hero-now")).toContainText("Iced Matcha");
    await expect(page.locator(hero)).toHaveAttribute("data-active", "1", { timeout: 6000 });
    await expect(page.getByTestId("hero-now")).toContainText("Iced Latte");
    expect(await liquidColour(page)).not.toBe(before);

    // and keeps going
    await expect(page.locator(hero)).toHaveAttribute("data-active", "2", { timeout: 6000 });
  });

  test("the swirl changes the current drink", async ({ page }) => {
    await page.goto("/");
    await page.waitForSelector(`${card}[data-ready]`);
    await expect(page.locator(card)).toHaveAttribute("data-phase", "idle", { timeout: 5000 });
    const before = (await page.getByTestId("hero-now").getAttribute("data-drink")) ?? "";
    await page.getByTestId("hero-next").click();
    await expect(page.locator(card)).toHaveAttribute("data-swirling", "true");
    await expect(page.getByTestId("hero-now")).not.toHaveAttribute("data-drink", before);
    await expect(page.locator(card)).not.toHaveAttribute("data-swirling", "true", { timeout: 3000 });
  });

  test("the active drink changes, and the current drink is always named for screen readers", async ({ page }) => {
    await page.goto("/");
    await page.waitForSelector(`${card}[data-ready]`);
    const seen = await page.evaluate(
      () =>
        new Promise<string[]>((done) => {
          const hero = document.querySelector('[data-testid="hero"]') as HTMLElement;
          const states: string[] = [];
          const start = performance.now();
          const tick = () => {
            states.push(`${hero.dataset.active}|${document.querySelector('[data-testid="hero-now"]')?.textContent ?? ""}`);
            if (performance.now() - start < 5500) requestAnimationFrame(tick);
            else done(states);
          };
          requestAnimationFrame(tick);
        }),
    );
    expect(new Set(seen.map((state) => state.split("|")[0])).size).toBeGreaterThan(1); // it moved on to the next drink
    for (const state of seen) expect(state).toMatch(/^[0-5]\|.*(Iced|Berry|Peanut|Minty|Salted)/);
  });

  test("phone: once a swirl completes, the tiles' drink is the liquid in the glass; the headline is clear of the nav", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.waitForSelector(`${card}[data-ready]`);
    const seen = await page.evaluate(
      () =>
        new Promise<{ mismatches: string[]; changes: number; navGap: number }>((done) => {
          const now = document.querySelector<HTMLElement>('[data-testid="hero-now"]')!;
          const canvas = document.querySelector<HTMLElement>('[data-testid="hero-liquid"]')!;
          const cardEl = document.querySelector<HTMLElement>('[data-testid="hero-card"]')!;
          const title = document.querySelector(".hero-title")!;
          const nav = document.querySelector('[data-testid="nav-pill"], .nav-pill');
          const mismatches: string[] = [];
          const names = new Set<string>();
          const start = performance.now();
          const tick = () => {
            if (cardEl.dataset.phase === "idle" && !cardEl.hasAttribute("data-swirling") && canvas.dataset.painted) {
              names.add(now.dataset.index ?? "");
              if (now.dataset.index !== canvas.dataset.painted) mismatches.push(`${now.textContent} on ${canvas.dataset.painted}`);
            }
            if (performance.now() - start < 11000) requestAnimationFrame(tick);
            else done({ mismatches, changes: names.size, navGap: nav ? nav.getBoundingClientRect().top - title.getBoundingClientRect().bottom : 99 });
          };
          requestAnimationFrame(tick);
        }),
    );
    expect(seen.changes).toBeGreaterThan(1); // it swirled to at least one more drink
    expect(seen.mismatches).toEqual([]);
    expect(seen.navGap).toBeGreaterThanOrEqual(16);
  });

  test("the first panel clears within 1.2s, on a phone too", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/");
    await page.waitForSelector(`${card}[data-ready]`);
    await page.waitForTimeout(1200);
    const covered = await page.evaluate(() => {
      const panelEl = document.querySelector(".hero-panel")!;
      const panel = panelEl.getBoundingClientRect();
      const box = document.querySelector('[data-testid="hero-card"]')!.getBoundingClientRect();
      return Number(getComputedStyle(panelEl).opacity) > 0.01 && panel.top < box.bottom - 2;
    });
    expect(covered).toBe(false);
  });

  test("nothing is written on the glass: no drink name, no price", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await page.waitForSelector(`${card}[data-ready]`);
    await expect(page.getByTestId("hero-label")).toHaveCount(0);
    await expect(page.getByTestId("hero-add")).toHaveCount(0);
    await expect(page.locator(`${card} .price`)).toHaveCount(0);
    await expect(page.locator(card)).not.toContainText("$");
  });

  test("no backdrop in the glass: its cut-out is transparent past the walls, and the liquid is clipped by the same silhouette", async ({ page }) => {
    await page.goto("/");
    await page.waitForSelector(`${card}[data-ready]`);
    const clip = page.getByTestId("hero-liquid-clip");
    const glassSrc = await page.locator(".hero-glass img").getAttribute("src");
    expect(await clip.evaluate((el) => getComputedStyle(el).maskImage || getComputedStyle(el).webkitMaskImage)).toContain(glassSrc!.replace(/-\d+\.webp$/, ""));
    await expect(clip.locator("canvas")).toHaveCount(1);
    // the glass narrows toward its foot: below the rim, the outermost columns of the cut-out are empty
    const alpha = await page.evaluate(async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext("2d")!;
      ctx.drawImage(img, 0, 0);
      const at = (fx: number, fy: number) => ctx.getImageData(Math.round(fx * (c.width - 1)), Math.round(fy * (c.height - 1)), 1, 1).data[3];
      return [at(0, 0.7), at(1, 0.7), at(0.985, 0.75), at(0.01, 0.75), at(0.5, 0.7)];
    }, glassSrc!);
    expect(alpha.slice(0, 4)).toEqual([0, 0, 0, 0]);
    expect(alpha[4]).toBe(255);
  });

  test("there is only ONE glass and ONE scene photo in the hero", async ({ page }) => {
    await page.goto("/");
    await page.waitForSelector(`${card}[data-ready]`);
    await expect(page.locator(".hero-glass")).toHaveCount(1);
    await expect(page.locator(".hero-photo img")).toHaveCount(1);
    await expect(page.locator(".hero-liquid")).toHaveCount(1);
    await page.getByTestId("hero-next").click();
    await expect(page.locator(".hero-glass")).toHaveCount(1);
  });

  test("does not pause on hover", async ({ page }) => {
    await page.goto("/");
    await page.waitForSelector(`${card}[data-ready]`);
    await page.locator(card).hover({ position: { x: 300, y: 300 } });
    await expect(page.locator(hero)).toHaveAttribute("data-active", "1", { timeout: 7000 });
  });

  test("pauses when the hero is off-screen", async ({ page }) => {
    await page.goto("/");
    await page.waitForSelector(`${card}[data-ready]`);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(page.locator(card)).toHaveAttribute("data-autoplay", "off");
    const active = await page.locator(hero).getAttribute("data-active");
    await page.waitForTimeout(4500);
    await expect(page.locator(hero)).toHaveAttribute("data-active", active ?? "");
  });

  test("tiles drift slowly along the arc", async ({ page }) => {
    await page.goto("/");
    await page.waitForSelector(`${card}[data-ready]`);
    await expect(page.locator(card)).toHaveAttribute("data-phase", "idle", { timeout: 5000 });
    const tile = page.getByTestId("hero-tile-iced-latte");
    const before = await tile.boundingBox();
    await page.waitForTimeout(1500);
    const after = await tile.boundingBox();
    expect(before && after && Math.hypot(before.x - after.x, before.y - after.y)).toBeGreaterThan(20);
  });

  test.describe("manual controls", () => {
    // Reduced motion switches off the loop, which makes the controls deterministic to test.
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto("/");
      await page.waitForSelector(`${card}[data-ready]`);
      await expect(page.locator(card)).toHaveAttribute("data-autoplay", "off");
    });

    test("reduced motion keeps the hero static on the first drink", async ({ page }) => {
      await expect(page.locator(card)).toHaveAttribute("data-phase", "static");
      await page.waitForTimeout(4000);
      await expect(page.locator(hero)).toHaveAttribute("data-active", "0");
      await expect(page.getByTestId("hero-now")).toContainText("Iced Matcha");
    });

    test("‹ › step through all six drinks and wrap", async ({ page }) => {
      const colours = new Set<string | null>([await liquidColour(page)]);
      for (let i = 1; i <= 5; i++) {
        await page.getByTestId("hero-next").click();
        await expect(page.locator(hero)).toHaveAttribute("data-active", String(i));
        colours.add(await liquidColour(page));
      }
      expect(colours.size).toBe(6); // every drink has its own liquid

      await page.getByTestId("hero-next").click(); // wraps 06 to 01
      await expect(page.locator(hero)).toHaveAttribute("data-active", "0");
      await page.getByTestId("hero-prev").click(); // wraps 01 to 06
      await expect(page.locator(hero)).toHaveAttribute("data-active", "5");
      await expect(page.getByTestId("hero-now")).toContainText("Salted Caramel");
    });

    test("clicking a tile jumps to its drink", async ({ page }) => {
      const before = await liquidColour(page);
      await page.getByTestId("hero-tile-berry-bliss").click();
      await expect(page.locator(hero)).toHaveAttribute("data-drink", "berry-bliss");
      await expect(page.getByTestId("hero-now")).toContainText("Berry Bliss");
      expect(await liquidColour(page)).not.toBe(before);
    });

    test("each drink's tiles show only that drink's own ingredients", async ({ page }) => {
      const shownIngredients = () =>
        page.$$eval('[data-testid^="hero-tile-"] .hero-tile-cut[data-on="true"] img', (imgs) =>
          [...new Set(imgs.map((img) => (img.getAttribute("src") ?? "").replace(/^.*\/(cut-[a-z-]+)-\d+\.\w+$/, "$1")))].sort(),
        );
      expect(await shownIngredients()).toEqual(["cut-ice", "cut-matcha-powder", "cut-matcha-whisked", "cut-milk"]);
      await page.getByTestId("hero-next").click();
      // reduced motion: tiles, liquid and name change together in one short cross-fade
      await expect.poll(shownIngredients).toEqual(["cut-coffee-beans", "cut-espresso", "cut-ice", "cut-milk"]);
      await expect(page.getByTestId("hero-now")).toContainText("Iced Latte");
      expect(await page.getByTestId("hero-liquid").getAttribute("data-drink")).toBe("1");
    });
  });
});

test.describe("hero: tiles and liquid in sync", () => {
  // each drink's own ingredients, by drink id, as the cut-out file names the tiles show
  const tilesOf: Record<string, string[]> = Object.fromEntries(site.heroDrinks.map((d) => [d.key, d.tiles.map((t) => t.replace(/^ing-/, "cut-"))]));
  for (const [w, h] of [[390, 844], [1440, 900]] as const) {
    test(`${w}: over two full loops every visible tile belongs to the current drink`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width: w, height: h });
      await page.goto("/");
      await page.waitForSelector(`${card}[data-ready]`);
      const samples = await page.evaluate(
        () =>
          new Promise<Array<{ t: number; drink: string; tiles: string[] }>>((done) => {
            const out: Array<{ t: number; drink: string; tiles: string[] }> = [];
            const heroEl = document.querySelector('[data-testid="hero"]') as HTMLElement;
            const nowEl = document.querySelector('[data-testid="hero-now"]') as HTMLElement;
            let wraps = 0;
            let last = heroEl.dataset.active;
            const start = performance.now();
            const id = window.setInterval(() => {
              const active = heroEl.dataset.active;
              if (last !== "0" && active === "0") wraps++;
              last = active;
              const tiles = [...document.querySelectorAll<HTMLElement>(".hero-tile")]
                .filter((t) => {
                  const r = t.getBoundingClientRect();
                  const img = t.querySelector("img");
                  return Number(getComputedStyle(t).opacity) > 0.05 && r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight && img?.complete && img.naturalWidth > 0;
                })
                .map((t) => (t.querySelector("img")!.currentSrc.match(/(cut-[a-z-]+?)-\d+\.\w+$/) ?? [])[1] ?? "");
              out.push({ t: Math.round(performance.now() - start), drink: nowEl.dataset.drink ?? "", tiles });
              // two full loops: back to the first drink twice, then most of the way through again
              if (wraps >= 2 || performance.now() - start > 60_000) {
                window.clearInterval(id);
                done(out);
              }
            }, 150);
          }),
      );
      expect(samples.length).toBeGreaterThanOrEqual(12);
      const named = new Set(samples.map((s) => s.drink));
      expect(named.size).toBe(6); // every drink came round
      const wrong = samples.filter((s) => s.tiles.some((cut) => cut && !tilesOf[s.drink]?.includes(cut)));
      expect(wrong.map((s) => `${s.t}ms: ${s.drink} with ${s.tiles.join(",")}`)).toEqual([]);
    });
  }

  test("reduced motion: no flight or swirl; tiles and liquid change together", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await page.waitForSelector(`${card}[data-ready]`);
    await page.getByTestId("hero-next").click();
    await expect(page.getByTestId("hero-now")).toContainText("Iced Latte");
    await expect(page.locator(card)).not.toHaveAttribute("data-swirling", "true");
    const state = await page.evaluate(() => ({
      liquid: document.querySelector<HTMLElement>('[data-testid="hero-liquid"]')!.dataset.drink,
      tiles: document.querySelector<HTMLElement>('[data-testid="hero-now"]')!.dataset.index,
    }));
    expect(state).toEqual({ liquid: "1", tiles: "1" });
  });
});

test.describe("hero: the wordmark and the headline fit every screen", () => {
  for (const w of [768, 1280, 1366, 1440, 1920]) {
    test(`${w}: the emblem and all five letters of LE BON are inside the viewport, 24px clear`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: Math.round(w * 0.5625) });
      await page.goto("/");
      await page.waitForSelector(`${card}[data-phase="idle"]`, { timeout: 15000 });
      await page.evaluate(() => document.fonts.ready);
      for (const sel of [".hero-brand-logo", ".hero-brand-le", ".hero-brand-bon"]) {
        const box = (await page.locator(sel).boundingBox())!;
        expect(box.x, sel).toBeGreaterThanOrEqual(24);
        expect(box.x + box.width, sel).toBeLessThanOrEqual(w - 24);
      }
      // the emblem sits immediately left of "LE", as tall as the capitals
      const lockup = await page.evaluate(() => {
        const logo = document.querySelector(".hero-brand-logo")!.getBoundingClientRect();
        const le = document.querySelector(".hero-brand-le")!;
        const range = document.createRange();
        range.selectNodeContents(le.lastChild!);
        const text = range.getBoundingClientRect();
        const fs = parseFloat(getComputedStyle(le).fontSize);
        return { gap: text.left - logo.right, h: logo.height, fs, cap: parseFloat(getComputedStyle(document.querySelector(".hero-card")!).getPropertyValue("--cap") || "0.7") };
      });
      expect(lockup.gap).toBeGreaterThanOrEqual(0);
      expect(lockup.gap).toBeLessThan(lockup.fs * 0.3);
      expect(Math.abs(lockup.h - lockup.fs * lockup.cap)).toBeLessThan(2);
    });
  }

  test("390: the phone wordmark is one line, fully inside", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.waitForSelector(`${card}[data-ready]`);
    await page.evaluate(() => document.fonts.ready);
    const [le, bon] = await Promise.all([".hero-brand-le", ".hero-brand-bon"].map((sel) => page.locator(sel).boundingBox()));
    expect(le!.x).toBeGreaterThanOrEqual(0);
    expect(bon!.x + bon!.width).toBeLessThanOrEqual(390);
    expect(Math.abs(le!.y - bon!.y)).toBeLessThan(2);
  });

  for (const [w, h] of [[1280, 720], [1366, 768], [1440, 900], [1920, 1080], [390, 844]] as const) {
    test(`${w}x${h}: the kicker, the whole headline and the arrows are on the first screen`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await page.goto("/");
      await page.waitForSelector(`${card}[data-phase="idle"]`, { timeout: 15000 });
      await page.evaluate(() => document.fonts.ready);
      const parts = w >= 768 ? [".hero-kicker", ".hero-title", '[data-testid="hero-prev"]', '[data-testid="hero-next"]'] : [".hero-title", '[data-testid="hero-prev"]', '[data-testid="hero-next"]'];
      for (const sel of parts) {
        const box = (await page.locator(sel).boundingBox())!;
        expect(box.y, sel).toBeGreaterThanOrEqual(0);
        expect(box.y + box.height, sel).toBeLessThanOrEqual(h);
        expect(box.x, sel).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, sel).toBeLessThanOrEqual(w);
      }
      if (w >= 768) {
        // and on wide screens it sits under the glass, not over its base
        const glass = (await page.locator(".hero-glass").boundingBox())!;
        const kicker = (await page.locator(".hero-kicker").boundingBox())!;
        expect(kicker.y).toBeGreaterThanOrEqual(glass.y + glass.height - 2);
      }
    });
  }
});

test.describe("hero on phones: the scene sits high, nothing overlaps", () => {
  for (const [w, h] of [[390, 844], [375, 667]] as const) {
    test(`${w}x${h}: emblem 24px under the header, the wordmark under it, the glass right under it, the headline under the glass, all above the nav pill`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await page.goto("/");
      await page.waitForSelector(`${card}[data-phase="idle"]`, { timeout: 15000 });
      await page.evaluate(() => document.fonts.ready);
      const m = await page.evaluate(() => {
        const R = (sel: string) => {
          const b = document.querySelector(sel)!.getBoundingClientRect();
          return { x: b.left, y: b.top, r: b.right, b: b.bottom };
        };
        const tiles = [...document.querySelectorAll<HTMLElement>(".hero-tile")]
          .filter((t) => Number(getComputedStyle(t).opacity) > 0.05)
          .map((t) => {
            const img = t.querySelector("img")!.getBoundingClientRect();
            return { x: img.left, y: img.top, r: img.right, b: img.bottom };
          });
        return { header: R(".hero-header"), logo: R(".hero-brand-logo"), le: R(".hero-brand-le"), bon: R(".hero-brand-bon"), glass: R(".hero-glass"), title: R(".hero-title"), prev: R('[data-testid="hero-prev"]'), next: R('[data-testid="hero-next"]'), pill: R(".nav-pill"), tiles };
      });
      type Box = { x: number; y: number; r: number; b: number };
      const hit = (a: Box, b: Box) => a.x < b.r && a.r > b.x && a.y < b.b && a.b > b.y;
      // the emblem starts ~24px under the header, centred, above the wordmark; the glass follows directly
      expect(Math.abs(m.logo.y - (m.header.b + 24))).toBeLessThanOrEqual(8);
      expect(m.logo.b).toBeLessThanOrEqual(m.le.y + 14);
      expect(Math.abs((m.logo.x + m.logo.r) / 2 - w / 2)).toBeLessThan(3);
      expect(m.glass.y).toBeGreaterThanOrEqual(m.le.y);
      expect(m.glass.y).toBeLessThanOrEqual(m.le.b + 12);
      // the headline sits fully below the glass's base, and touches nothing
      expect(m.title.y).toBeGreaterThanOrEqual(m.glass.b);
      for (const [name, box] of [["glass", m.glass], ["prev", m.prev], ["next", m.next]] as const) expect(hit(m.title, box), name).toBe(false);
      for (const tile of m.tiles) expect(hit(m.title, tile)).toBe(false);
      for (const arrow of [m.prev, m.next]) {
        expect(hit(arrow, m.glass)).toBe(false);
      }
      // everything fits on the first screen, above the bottom nav pill
      for (const [name, box] of [["logo", m.logo], ["le", m.le], ["bon", m.bon], ["glass", m.glass], ["title", m.title], ["prev", m.prev], ["next", m.next]] as const) {
        expect(box.y, name).toBeGreaterThanOrEqual(0);
        expect(box.b, name).toBeLessThanOrEqual(m.pill.y);
      }
    });
  }
});
