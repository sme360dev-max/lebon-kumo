import { expect, test } from "@playwright/test";

test.describe("home: Lumi Lane V1 structure", () => {
  test("hero, story, explore and the footer are there; nothing else", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("hero")).toBeVisible();
    await expect(page.getByTestId("home-story")).toBeVisible();
    await expect(page.getByTestId("home-explore")).toBeVisible();
    await expect(page.getByTestId("footer")).toBeVisible();
    // the old home blocks live on their own pages now
    await expect(page.getByTestId("menu-explorer")).toHaveCount(0);
    await expect(page.locator(".product")).toHaveCount(0);
  });

  test("the story link goes to /about", async ({ page }) => {
    await page.goto("/");
    await page.getByTestId("link-about").click();
    await expect(page).toHaveURL(/\/about\/?$/);
  });

  test("moving the mouse over Explore drops dishes along the path", async ({ page }) => {
    await page.goto("/");
    const stage = page.getByTestId("explore-stage");
    await stage.scrollIntoViewIfNeeded();
    const box = (await stage.boundingBox())!;
    for (let i = 0; i < 8; i++) {
      await page.mouse.move(box.x + 160 + i * 100, box.y + box.height * 0.55, { steps: 3 });
      await page.waitForTimeout(30);
    }
    await expect(stage).toHaveAttribute("data-pointer-trail", "");
    expect(Number(await stage.getAttribute("data-drops"))).toBeGreaterThanOrEqual(5);
    const visibleDrops = await page.$$eval("[data-trail-drop]", (drops) => drops.filter((d) => Number(getComputedStyle(d).opacity) > 0.05).length);
    expect(visibleDrops).toBeGreaterThan(0);
    // leaving the panel ends the trail
    await page.mouse.move(5, 5);
    await expect(stage).not.toHaveAttribute("data-pointer-trail", "");
  });

  test("Explore starts empty, over a line drawing of the cabinet that draws itself in", async ({ page }) => {
    await page.goto("/");
    const stage = page.getByTestId("explore-stage");
    // no static row of dishes any more
    await expect(page.locator(".explore-strip, .explore-strip-item")).toHaveCount(0);
    await expect(page.locator("[data-trail-drop]").first()).toHaveCSS("opacity", "0");
    const art = page.getByTestId("counter-line-art");
    expect(await art.locator("path").count()).toBeGreaterThan(40);
    const offset = () => art.locator("path").first().evaluate((el) => parseFloat(getComputedStyle(el).strokeDashoffset));
    expect(await offset()).toBeGreaterThan(0.9); // not drawn yet
    await stage.scrollIntoViewIfNeeded();
    await expect(stage).toHaveAttribute("data-drawn", "");
    await expect.poll(offset, { timeout: 5000 }).toBeLessThan(0.02); // drawn, in about 2s
    await expect(page.locator(".explore-headline")).toHaveText("Explore Le Bon");
    await expect(page.getByTestId("explore-hint")).toContainText("Move your mouse");
  });

  test("reduced motion: no trail, the drawing is simply there", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const stage = page.getByTestId("explore-stage");
    await stage.scrollIntoViewIfNeeded();
    const box = (await stage.boundingBox())!;
    for (let i = 0; i < 6; i++) await page.mouse.move(box.x + 160 + i * 110, box.y + box.height / 2, { steps: 3 });
    await expect(stage).not.toHaveAttribute("data-drops", /.+/);
    await expect(page.locator(".explore-trail")).toBeHidden();
    expect(await page.getByTestId("counter-line-art").locator("path").first().evaluate((el) => parseFloat(getComputedStyle(el).strokeDashoffset))).toBe(0);
  });

  test("touch screens: a slow automatic trail keeps the panel from staying empty", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    await page.goto("/");
    const stage = page.getByTestId("explore-stage");
    await stage.scrollIntoViewIfNeeded();
    await expect.poll(async () => Number((await stage.getAttribute("data-drops")) ?? 0), { timeout: 9000 }).toBeGreaterThan(2);
    await context.close();
  });

  test("the three links route to Menu, Book a Table and the Passport", async ({ page }) => {
    const routes: Array<[string, RegExp]> = [
      ["home-explore-menu", /\/menu\/?$/],
      ["home-explore-book", /\/book\/?$/],
      ["home-explore-passport", /\/passport\/?$/],
    ];
    for (const [id, url] of routes) {
      await page.goto("/");
      await page.getByTestId(id).click();
      await expect(page).toHaveURL(url);
    }
  });

  test("footer illustration: the client's painting whole (2:1 in a colour band from 768px, the original 3:2 on phones), never cropped, stretched or upscaled", async ({ page }) => {
    const alt = "Illustration of Le Bon Coffee House & Bar's shopfront in Dernancourt";
    for (const w of [360, 390, 768, 1024, 1440, 1920, 2560]) {
      const wide = w >= 768;
      await page.setViewportSize({ width: w, height: 900 });
      await page.goto("/visit/");
      // the order: the link columns, the band, the copyright row, the demo note at the very bottom
      if (w === 1440) {
        const ys = await page.evaluate(() => [".lfooter-grid", "[data-testid=footer-band]", ".lfooter-bar", ".lfooter-demo"].map((sel) => document.querySelector(sel)!.getBoundingClientRect().top));
        expect([...ys].sort((a, b) => a - b)).toEqual(ys);
        expect(await page.getByTestId("footer").evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(await page.locator(".lfooter-demo").evaluate((el) => getComputedStyle(el.parentElement!).backgroundColor));
      }
      const scene = page.getByTestId("footer-scene");
      // the height is reserved before the picture loads
      const before = (await scene.boundingBox())!;
      if (wide) expect(Math.round(before.height)).toBe(Math.round(Math.min(560, Math.max(340, 0.3 * w))));
      else expect(before.width / before.height).toBeCloseTo(3 / 2, 1);
      expect(Math.round(before.width)).toBe(w);
      await scene.scrollIntoViewIfNeeded();
      const img = scene.locator("img");
      await expect(img).toHaveAttribute("alt", alt);
      await expect(img).toHaveAttribute("loading", "lazy");
      await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
      expect(await img.evaluate((el: HTMLImageElement) => el.currentSrc)).toMatch(wide ? /\/img\/footer\/footer-2x1-\d+\.(avif|webp)$/ : /\/img\/footer\/footer-phone-\d+\.(avif|webp)$/);
      // nothing is laid over the painting
      expect(await scene.evaluate((el) => [...el.querySelectorAll("*")].filter((n) => !["PICTURE", "SOURCE", "IMG"].includes(n.tagName)).length)).toBe(0);
      const box = (await scene.boundingBox())!;
      expect(box.height).toBeCloseTo(before.height, 0);
      const pic = (await img.boundingBox())!;
      if (wide) {
        // centred at the band's full height and its own 2:1 width: never cropped, never stretched, never upscaled
        expect(pic.height).toBeCloseTo(box.height, 0);
        expect(pic.width / pic.height).toBeCloseTo(2, 2);
        expect(Math.abs(pic.x + pic.width / 2 - w / 2)).toBeLessThan(2);
        expect(pic.height).toBeLessThanOrEqual(1024);
        // its edges fade into the flat colour bands that continue the scene
        expect(await img.evaluate((el) => getComputedStyle(el).maskImage)).toContain("linear-gradient");
        expect(await scene.evaluate((el) => getComputedStyle(el).backgroundImage.match(/linear-gradient/g)?.length)).toBe(2);
      } else {
        expect(pic.width).toBeCloseTo(w, 0);
        expect(pic.width / pic.height).toBeCloseTo(3 / 2, 1);
        expect(await scene.evaluate((el) => getComputedStyle(el).backgroundImage)).toBe("none");
      }
    }
  });

  test("footer links work", async ({ page }) => {
    await page.goto("/");
    const footer = page.getByTestId("footer");
    for (const [label, url] of [
      ["About", /\/about\/?$/],
      ["Menu", /\/menu\/?$/],
      ["Visit Us", /\/visit\/?$/],
      ["Book a Table", /\/book\/?$/],
      ["Le Bon Passport", /\/passport\/?$/],
    ] as const) {
      await expect(footer.getByRole("link", { name: label, exact: true })).toHaveAttribute("href", url);
    }
    await footer.getByTestId("footer-book").click();
    await expect(page).toHaveURL(/\/book\/?$/);
    await page.getByTestId("footer").getByRole("link", { name: "Menu", exact: true }).click();
    // (from /book, whose scene has a whole cast to load: a little longer under a busy test run)
    await expect(page).toHaveURL(/\/menu\/?$/, { timeout: 10_000 });
  });

  test("home stays short: at most 4.5 screens at 1440x900", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    // the bigger Explore panel, the photos around the story and the logo footer added about 400px
    expect(height).toBeLessThanOrEqual(900 * 4.5);
  });

  test("home is short on a phone too (at most 7 screens)", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/");
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    expect(height).toBeLessThanOrEqual(812 * 7);
  });

  test("the hero is full bleed: edge to edge, the whole first screen", async ({ page }) => {
    await page.goto("/");
    const box = await page.getByTestId("hero-card").boundingBox();
    expect(box).toEqual({ x: 0, y: 0, width: 1440, height: 900 });
  });

  test("phones: the nav pill floats at the bottom and opens the pages", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/");
    const pill = page.getByTestId("nav-pill");
    await expect(pill).toBeVisible();
    await pill.getByText("About").click();
    await expect(page).toHaveURL(/\/about\/?$/);
  });

  test("Instagram is hidden everywhere while the account is suspended", async ({ page }) => {
    for (const path of ["/", "/visit/", "/about/", "/menu/"]) {
      await page.goto(path);
      await expect(page.locator('a[href*="instagram.com"]')).toHaveCount(0);
    }
  });

  test.describe("the story sentence", () => {
    const pills = ["brunch", "latte", "pancakes"];
    const clipOf = (page: import("@playwright/test").Page, pill: string) =>
      page.getByTestId(`story-pill-${pill}`).locator(".istory-pill").evaluate((el) => getComputedStyle(el).clipPath);

    test("desktop: three inline pills open and the words fill as you scroll, with no pinning", async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto("/");
      const story = page.getByTestId("home-story");
      await expect(story).toHaveAttribute("data-mode", "scrub");
      await expect(page.locator(".istory-pill-wrap")).toHaveCount(3);
      await expect(page.locator(".pin-spacer")).toHaveCount(0);
      // before the sentence is reached: words faint, pills shut
      const lastWord = page.locator(".istory-word").last();
      expect(Number(await lastWord.evaluate((el) => getComputedStyle(el).opacity))).toBeLessThan(0.3);
      expect(await clipOf(page, "pancakes")).toContain("50%");
      // scroll the sentence to the middle of the screen: everything has filled
      const top = await page.locator(".istory-sentence").evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
      await page.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), top - 200);
      await expect.poll(() => lastWord.evaluate((el) => Number(getComputedStyle(el).opacity))).toBeGreaterThan(0.95);
      for (const pill of pills) {
        await expect.poll(() => clipOf(page, pill)).not.toContain("50%");
        await expect(page.getByTestId(`story-pill-${pill}`).locator("img").first()).toBeVisible();
        // pills sit inline in the sentence: about 1.6em by 0.9em
        const box = (await page.getByTestId(`story-pill-${pill}`).boundingBox())!;
        expect(box.width / box.height).toBeGreaterThan(1.6);
        expect(box.width / box.height).toBeLessThan(1.95);
      }
      // not pinned: the section scrolled with the page
      expect((await story.boundingBox())!.y).toBeLessThan(0);
      await expect(page.locator(".istory-word--accent")).toHaveText(["Lebanese", "touch,"]);
    });

    test("hover or focus on a pill shows a preview with the dish name, without moving the text", async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto("/");
      const top = await page.locator(".istory-sentence").evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
      await page.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), top - 300);
      const sentence = page.locator(".istory-sentence");
      const before = await sentence.boundingBox();
      const preview = page.getByTestId("story-preview-brunch");
      await expect(preview).toBeHidden();
      await page.getByTestId("story-pill-brunch").hover();
      await expect(preview).toBeVisible();
      await expect(preview).toContainText("A big breakfast plate");
      await expect.poll(async () => Math.round((await preview.boundingBox())!.width)).toBeGreaterThanOrEqual(255);
      expect(await sentence.boundingBox()).toEqual(before);
      await page.mouse.move(5, 5);
      await expect(preview).toBeHidden();
      // keyboard
      await page.getByTestId("story-pill-pancakes").locator("button").focus();
      await expect(page.getByTestId("story-preview-pancakes")).toBeVisible();
    });

    test("phones: fills on enter, a tap opens the preview inside the screen", async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto("/");
      const story = page.getByTestId("home-story");
      await page.locator(".istory-sentence").scrollIntoViewIfNeeded();
      await expect(story).toHaveAttribute("data-revealed", "");
      await expect(story).not.toHaveAttribute("data-mode", /.+/);
      await expect.poll(() => clipOf(page, "pancakes")).not.toContain("50%");
      for (const pill of pills) {
        await page.getByTestId(`story-pill-${pill}`).locator("button").click();
        const preview = page.getByTestId(`story-preview-${pill}`);
        await expect(preview).toBeVisible();
        await expect.poll(async () => (await preview.boundingBox())!.x).toBeGreaterThanOrEqual(0);
        const box = (await preview.boundingBox())!;
        expect(box.x + box.width).toBeLessThanOrEqual(375);
      }
      // a tap anywhere else closes it
      await page.locator(".home-eyebrow").click();
      await expect(page.getByTestId("story-preview-pancakes")).toBeHidden();
    });

    test("reduced motion: the sentence is simply there", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto("/");
      await expect(page.locator(".istory-word").first()).toHaveCSS("opacity", "1");
      expect(await clipOf(page, "brunch")).toBe("none");
    });
  });

  test("hovering a link brings up its photo, which hides again on leave", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    const link = page.getByTestId("home-explore-book");
    await link.scrollIntoViewIfNeeded();
    const peek = page.getByTestId("home-explore-book-peek");
    const opacity = () => peek.evaluate((el) => Number(getComputedStyle(el).opacity));
    expect(await opacity()).toBeLessThan(0.05);
    const box = (await link.boundingBox())!;
    await page.mouse.move(box.x + 40, box.y + box.height / 2);
    await page.mouse.move(box.x + 120, box.y + box.height / 2, { steps: 4 });
    await expect.poll(opacity).toBeGreaterThan(0.9);
    await expect(peek.locator("img")).toBeVisible();
    await page.mouse.move(5, 5);
    await expect.poll(opacity).toBeLessThan(0.05);
  });
});
