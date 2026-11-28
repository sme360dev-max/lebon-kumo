import { type Page, expect, test } from "@playwright/test";
import site from "../../src/data/site.json";

const hero = '[data-testid="hero"]';
const card = '[data-testid="hero-card"]';

/** The colour of the liquid currently in the glass. */
const liquidColour = (page: Page) => page.getByTestId("hero-liquid").getAttribute("data-colour");

test.describe("hero: one photo, the liquid swirls", () => {
  test("the loop runs: panel, intro, then the next drink swirls in and the label changes", async ({ page }) => {
    await page.goto("/");
    await page.waitForSelector(`${card}[data-ready]`);
    await expect(page.locator(card)).toHaveAttribute("data-phase", "intro");
    await expect(page.locator(card)).toHaveAttribute("data-autoplay", "on");
    await expect(page.locator(hero)).toHaveAttribute("data-active", "0");
    const before = await liquidColour(page);

    await expect(page.locator(card)).toHaveAttribute("data-phase", "idle", { timeout: 5000 });
    await expect(page.getByTestId("hero-label")).toContainText("Iced Matcha");
    await expect(page.locator(hero)).toHaveAttribute("data-active", "1", { timeout: 6000 });
    await expect(page.getByTestId("hero-label")).toContainText("Iced Latte");
    expect(await liquidColour(page)).not.toBe(before);

    // and keeps going
    await expect(page.locator(hero)).toHaveAttribute("data-active", "2", { timeout: 6000 });
  });

  test("the swirl changes the label on the glass", async ({ page }) => {
    await page.goto("/");
    await page.waitForSelector(`${card}[data-ready]`);
    await expect(page.locator(card)).toHaveAttribute("data-phase", "idle", { timeout: 5000 });
    const before = (await page.getByTestId("hero-label").locator(".hero-label-name").textContent()) ?? "";
    await page.getByTestId("hero-next").click();
    await expect(page.locator(card)).toHaveAttribute("data-swirling", "true");
    await expect(page.getByTestId("hero-label").locator(".hero-label-name")).not.toHaveText(before);
    await expect(page.locator(card)).not.toHaveAttribute("data-swirling", "true", { timeout: 3000 });
  });

  test("the active drink changes, and the label always names a drink", async ({ page }) => {
    await page.goto("/");
    await page.waitForSelector(`${card}[data-ready]`);
    const seen = await page.evaluate(
      () =>
        new Promise<string[]>((done) => {
          const hero = document.querySelector('[data-testid="hero"]') as HTMLElement;
          const states: string[] = [];
          const start = performance.now();
          const tick = () => {
            states.push(`${hero.dataset.active}|${document.querySelector('[data-testid="hero-label"]')?.textContent ?? ""}`);
            if (performance.now() - start < 5500) requestAnimationFrame(tick);
            else done(states);
          };
          requestAnimationFrame(tick);
        }),
    );
    expect(new Set(seen.map((state) => state.split("|")[0])).size).toBeGreaterThan(1); // it moved on to the next drink
    for (const state of seen) expect(state).toMatch(/^[0-5]\|.*(Iced|Berry|Peanut|Minty|Salted)/);
  });

  test("phone: the name on the glass always matches the liquid in it, and sits clear of the headline and the nav", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.waitForSelector(`${card}[data-ready]`);
    const seen = await page.evaluate(
      () =>
        new Promise<{ mismatches: string[]; changes: number; gaps: number[]; navGap: number }>((done) => {
          const label = document.querySelector<HTMLElement>('[data-testid="hero-label"]')!;
          const canvas = document.querySelector<HTMLElement>('[data-testid="hero-liquid"]')!;
          const title = document.querySelector(".hero-title")!;
          const nav = document.querySelector('[data-testid="nav-pill"], .nav-pill');
          const mismatches: string[] = [];
          const names = new Set<string>();
          const gaps: number[] = [];
          const start = performance.now();
          const tick = () => {
            // whenever the name is readable, it must name the drink the glass mostly shows
            if (Number(getComputedStyle(label).opacity) > 0.5) {
              names.add(label.dataset.index ?? "");
              if (label.dataset.index !== canvas.dataset.painted) mismatches.push(`${label.textContent} on ${canvas.dataset.painted}`);
              gaps.push(title.getBoundingClientRect().top - label.getBoundingClientRect().bottom);
            }
            if (performance.now() - start < 11000) requestAnimationFrame(tick);
            else done({ mismatches, changes: names.size, gaps, navGap: nav ? nav.getBoundingClientRect().top - title.getBoundingClientRect().bottom : 99 });
          };
          requestAnimationFrame(tick);
        }),
    );
    expect(seen.changes).toBeGreaterThan(1); // it swirled to at least one more drink
    expect(seen.mismatches).toEqual([]);
    expect(Math.min(...seen.gaps)).toBeGreaterThanOrEqual(16);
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

  test("the label on the glass has a contrast tone for every drink", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await page.waitForSelector(`${card}[data-ready]`);
    for (let i = 0; i < 6; i++) {
      if (i) await page.getByTestId("hero-next").click();
      expect(["ink", "light"]).toContain(await page.getByTestId("hero-label").getAttribute("data-tone"));
    }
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
      await expect(page.getByTestId("hero-label")).toContainText("Iced Matcha");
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
      await expect(page.getByTestId("hero-label")).toContainText("Salted Caramel");
    });

    test("clicking a tile jumps to its drink", async ({ page }) => {
      const before = await liquidColour(page);
      await page.getByTestId("hero-tile-berry-bliss").click();
      await expect(page.locator(hero)).toHaveAttribute("data-drink", "berry-bliss");
      await expect(page.getByTestId("hero-label")).toContainText("Berry Bliss");
      await expect(page.getByTestId("hero-label")).toContainText("$12.65");
      expect(await liquidColour(page)).not.toBe(before);
    });

    test("the label on the glass is the drink's name and price only: no order button", async ({ page }) => {
      const label = page.getByTestId("hero-label");
      await expect(label.locator("button")).toHaveCount(0);
      await expect(page.getByTestId("hero-add")).toHaveCount(0);
      await expect(label.locator(".hero-label-name")).toHaveText("Iced Matcha");
      await expect(label.locator(".hero-label-price")).toHaveText(/^\$\d+\.\d{2}$/);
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
      await expect(page.getByTestId("hero-label")).toContainText("Iced Latte");
      expect(await page.getByTestId("hero-liquid").getAttribute("data-drink")).toBe("1");
    });
  });
});

test.describe("hero: tiles, liquid and label in sync", () => {
  // each drink's own ingredients, as the cut-out file names the tiles show
  const tilesOf = site.heroDrinks.map((d) => d.tiles.map((t) => t.replace(/^ing-/, "cut-")));
  for (const [w, h] of [[390, 844], [1440, 900]] as const) {
    test(`${w}: over two full loops every visible tile belongs to the drink the label names`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width: w, height: h });
      await page.goto("/");
      await page.waitForSelector(`${card}[data-ready]`);
      const samples = await page.evaluate(
        () =>
          new Promise<Array<{ t: number; label: number; tiles: string[] }>>((done) => {
            const out: Array<{ t: number; label: number; tiles: string[] }> = [];
            const heroEl = document.querySelector('[data-testid="hero"]') as HTMLElement;
            const labelEl = document.querySelector('[data-testid="hero-label"]') as HTMLElement;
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
              out.push({ t: Math.round(performance.now() - start), label: Number(labelEl.dataset.index), tiles });
              // two full loops: back to the first drink twice, then most of the way through again
              if (wraps >= 2 || performance.now() - start > 60_000) {
                window.clearInterval(id);
                done(out);
              }
            }, 150);
          }),
      );
      expect(samples.length).toBeGreaterThanOrEqual(12);
      const named = new Set(samples.map((s) => s.label));
      expect(named.size).toBe(6); // every drink came round
      const wrong = samples.filter((s) => s.tiles.some((cut) => cut && !tilesOf[s.label].includes(cut)));
      expect(wrong.map((s) => `${s.t}ms: ${site.heroDrinks[s.label].key} with ${s.tiles.join(",")}`)).toEqual([]);
    });
  }

  test("reduced motion: no flight or swirl; tiles, liquid and label change together", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await page.waitForSelector(`${card}[data-ready]`);
    await page.getByTestId("hero-next").click();
    await expect(page.getByTestId("hero-label")).toContainText("Iced Latte");
    await expect(page.locator(card)).not.toHaveAttribute("data-swirling", "true");
    const state = await page.evaluate(() => ({
      liquid: document.querySelector<HTMLElement>('[data-testid="hero-liquid"]')!.dataset.drink,
      label: document.querySelector<HTMLElement>('[data-testid="hero-label"]')!.dataset.index,
    }));
    expect(state).toEqual({ liquid: "1", label: "1" });
  });
});

test.describe("hero: the wordmark and the headline fit every screen", () => {
  for (const w of [768, 1280, 1366, 1440, 1920]) {
    test(`${w}: all five letters of LE BON are inside the viewport, 24px clear`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: Math.round(w * 0.5625) });
      await page.goto("/");
      await page.waitForSelector(`${card}[data-phase="idle"]`, { timeout: 15000 });
      await page.evaluate(() => document.fonts.ready);
      for (const sel of [".hero-brand-le", ".hero-brand-bon"]) {
        const box = (await page.locator(sel).boundingBox())!;
        expect(box.x, sel).toBeGreaterThanOrEqual(24);
        expect(box.x + box.width, sel).toBeLessThanOrEqual(w - 24);
      }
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
    test(`${w}x${h}: the kicker, the whole headline and the arrows are on the first screen, clear of the label`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await page.goto("/");
      await page.waitForSelector(`${card}[data-phase="idle"]`, { timeout: 15000 });
      await page.evaluate(() => document.fonts.ready);
      const label = (await page.getByTestId("hero-label").boundingBox())!;
      const parts = w >= 768 ? [".hero-kicker", ".hero-title", '[data-testid="hero-prev"]', '[data-testid="hero-next"]'] : [".hero-title", '[data-testid="hero-prev"]', '[data-testid="hero-next"]'];
      for (const sel of parts) {
        const box = (await page.locator(sel).boundingBox())!;
        expect(box.y, sel).toBeGreaterThanOrEqual(0);
        expect(box.y + box.height, sel).toBeLessThanOrEqual(h);
        expect(box.x, sel).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, sel).toBeLessThanOrEqual(w);
      }
      // the headline block (kicker + title) never overlaps the label on the glass
      for (const sel of [".hero-kicker", ".hero-title"]) {
        const box = await page.locator(sel).boundingBox();
        if (!box || box.height === 0) continue;
        const overlap = box.x < label.x + label.width && box.x + box.width > label.x && box.y < label.y + label.height && box.y + box.height > label.y;
        expect(overlap, sel).toBe(false);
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
    test(`${w}x${h}: wordmark 24px under the header, the glass right under it, the headline under the glass, all above the nav pill`, async ({ page }) => {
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
        return { header: R(".hero-header"), le: R(".hero-brand-le"), bon: R(".hero-brand-bon"), glass: R(".hero-glass"), label: R('[data-testid="hero-label"]'), title: R(".hero-title"), prev: R('[data-testid="hero-prev"]'), next: R('[data-testid="hero-next"]'), pill: R(".nav-pill"), tiles };
      });
      type Box = { x: number; y: number; r: number; b: number };
      const hit = (a: Box, b: Box) => a.x < b.r && a.r > b.x && a.y < b.b && a.b > b.y;
      // the wordmark starts ~24px under the header, and the glass follows directly (no dark gap)
      expect(Math.abs(m.le.y - (m.header.b + 24))).toBeLessThanOrEqual(8);
      expect(m.glass.y).toBeGreaterThanOrEqual(m.le.y);
      expect(m.glass.y).toBeLessThanOrEqual(m.le.b + 12);
      // the headline sits fully below the glass's base, and touches nothing
      expect(m.title.y).toBeGreaterThanOrEqual(m.glass.b);
      for (const [name, box] of [["glass", m.glass], ["label", m.label], ["prev", m.prev], ["next", m.next]] as const) expect(hit(m.title, box), name).toBe(false);
      for (const tile of m.tiles) expect(hit(m.title, tile)).toBe(false);
      for (const arrow of [m.prev, m.next]) {
        expect(hit(arrow, m.glass)).toBe(false);
        expect(hit(arrow, m.label)).toBe(false);
      }
      // everything fits on the first screen, above the bottom nav pill
      for (const [name, box] of [["le", m.le], ["bon", m.bon], ["glass", m.glass], ["label", m.label], ["title", m.title], ["prev", m.prev], ["next", m.next]] as const) {
        expect(box.y, name).toBeGreaterThanOrEqual(0);
        expect(box.b, name).toBeLessThanOrEqual(m.pill.y);
      }
      // the label stays centred on the glass
      expect(Math.abs((m.label.x + m.label.r) / 2 - (m.glass.x + m.glass.r) / 2)).toBeLessThan(4);
      expect(m.label.y).toBeGreaterThan(m.glass.y);
      expect(m.label.b).toBeLessThan(m.glass.b);
    });
  }
});
