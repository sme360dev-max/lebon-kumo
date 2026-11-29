import { type Page, expect, test } from "@playwright/test";

const prices = (page: Page) =>
  page.locator('[data-testid="menu-flat"] .mrow').evaluateAll((rows) => rows.map((row) => Number((row as HTMLElement).dataset.price)));
const names = (page: Page) => page.locator('[data-testid="menu-flat"] .mrow-name').evaluateAll((els) => els.map((el) => el.textContent ?? ""));

// wait until the menu is interactive (hydrated) before driving it
const READY = '[data-testid="menu-explorer"][data-ready]';
const open = async (page: Page, url: string) => {
  await page.goto(url);
  await page.locator(READY).waitFor();
};

test.describe("menu page", () => {
  test("the full menu: 12 categories, 91 items, one row style, headings as full-width rows", async ({ page }) => {
    await open(page, "/menu/");
    await expect(page.getByTestId("menu-explorer")).toHaveAttribute("data-mode", "grouped");
    await expect(page.locator(".menu-section")).toHaveCount(12);
    await expect(page.locator(".menu-section .mrow")).toHaveCount(91);
    await expect(page.getByTestId("menu-count")).toHaveText("91 items");
    await expect(page.getByTestId("uber-link")).toHaveAttribute("href", /ubereats\.com/);
    // the search + sort row scrolls away with the page: not sticky, no backdrop
    await expect(page.getByTestId("menu-toolbar")).toHaveCSS("position", "static");
    await expect(page.getByTestId("menu-toolbar")).toHaveCSS("backdrop-filter", "none");
    await page.evaluate(() => window.scrollTo({ top: 1800, behavior: "instant" }));
    expect((await page.getByTestId("menu-toolbar").boundingBox())!.y + 60).toBeLessThan(0);
    // the old hero, dish tabs and pill row are gone
    await expect(page.getByTestId("breakfast")).toHaveCount(0);
    await expect(page.locator(".product, .product-grid, .filter-row")).toHaveCount(0);
    // the heading spans the list; it is never a cell of the rows grid
    const head = (await page.locator("#lunch .mgroup-head").boundingBox())!;
    const rows = (await page.locator("#lunch .mrows").boundingBox())!;
    expect(Math.abs(head.width - rows.width)).toBeLessThan(2);
    expect(head.y + head.height).toBeLessThanOrEqual(rows.y + 1);
    await expect(page.locator(".mrows .mgroup-head")).toHaveCount(0);
    // two columns on desktop; a 96px thumbnail only where there is a photo
    const first = (await page.locator("#lunch .mrow").nth(0).boundingBox())!;
    const second = (await page.locator("#lunch .mrow").nth(1).boundingBox())!;
    expect(second.x).toBeGreaterThan(first.x + first.width);
    await expect(page.locator('.mrow[data-photo="true"] .mrow-thumb')).toHaveCount(await page.locator('.mrow[data-photo="true"]').count());
    await expect(page.locator('.mrow[data-photo="false"] .mrow-thumb')).toHaveCount(0);
    const thumb = (await page.locator(".mrow-thumb").first().boundingBox())!;
    expect([Math.round(thumb.width), Math.round(thumb.height)]).toEqual([96, 96]);
    // the signatures named in business.json
    await expect(page.getByTestId("signatures").locator("li")).toHaveCount(5);
  });

  test("search filters live, highlights matches, and has an empty state with Clear search", async ({ page }) => {
    await open(page, "/menu/");
    const search = page.getByTestId("menu-search");
    await search.fill("matcha");
    await expect(page.getByTestId("menu-explorer")).toHaveAttribute("data-mode", "flat");
    const rows = page.locator('[data-testid="menu-flat"] .mrow');
    await expect(rows).not.toHaveCount(0);
    for (const text of await rows.allTextContents()) expect(text.toLowerCase()).toContain("matcha");
    await expect(page.locator(".mrow-hit").first()).toHaveText(/matcha/i);
    await expect(rows.first().locator(".mrow-cat")).toBeVisible(); // a flat list labels each item's category
    const count = await rows.count();
    await expect(page.getByTestId("menu-count")).toHaveText(`${count} ${count === 1 ? "result" : "results"}`);

    await search.fill("zzzz-nothing");
    await expect(page.getByTestId("menu-empty")).toContainText("zzzz-nothing");
    await expect(page.getByTestId("menu-count")).toHaveText("0 results");
    await page.getByTestId("clear-search").click();
    await expect(search).toHaveValue("");
    await expect(page.locator(".menu-section .mrow")).toHaveCount(91);
  });

  test("sorting: price low to high, high to low and A to Z give a flat list in that order", async ({ page }) => {
    await open(page, "/menu/");
    const sort = page.getByTestId("menu-sort");
    await sort.selectOption("price-asc");
    await expect(page.locator('[data-testid="menu-flat"] .mrow')).toHaveCount(91);
    const up = await prices(page);
    expect(up).toEqual([...up].sort((a, b) => a - b));
    expect(up[0]).toBeLessThan(up.at(-1)!);

    await sort.selectOption("price-desc");
    await expect.poll(async () => (await prices(page))[0]).toBe(Math.max(...up));
    const down = await prices(page);
    expect(down).toEqual([...down].sort((a, b) => b - a));

    await sort.selectOption("az");
    await expect.poll(async () => (await prices(page))[0]).not.toBe(Math.max(...up));
    const az = await names(page);
    expect(az).toEqual([...az].sort((a, b) => a.localeCompare(b)));

    // a category filters the flat list
    await page.getByTestId("cat-coffee").click();
    await expect(page.locator('[data-testid="menu-flat"] .mrow')).toHaveCount(15);
    await sort.selectOption("recommended");
    await expect(page.getByTestId("menu-explorer")).toHaveAttribute("data-mode", "grouped");
  });

  test("desktop: the sticky sidebar spies the scroll and jumps to a category", async ({ page }) => {
    await open(page, "/menu/");
    const sidebar = page.getByTestId("menu-sidebar");
    await expect(sidebar).toBeVisible();
    await expect(page.getByTestId("menu-chips")).toBeHidden();
    await expect(sidebar).toHaveCSS("position", "sticky");
    await expect(page.getByTestId("cat-all-day-breakfast")).toHaveAttribute("aria-current", "true");
    await expect(page.getByTestId("cat-coffee")).toContainText("15");

    await page.locator("#salads").evaluate((el) => window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 80, behavior: "instant" }));
    await expect(page.getByTestId("cat-salads")).toHaveAttribute("aria-current", "true");
    await expect(page.getByTestId("cat-all-day-breakfast")).not.toHaveAttribute("aria-current", "true");

    await page.getByTestId("cat-coffee").click();
    await expect(page.getByTestId("cat-coffee")).toHaveAttribute("aria-current", "true");
    await expect(page.locator("#coffee .mgroup-title")).toBeInViewport();
    await expect(page).toHaveURL(/cat=coffee/);
  });

  test("an item opens in a drawer with a quantity and Add to order; the URL carries ?item=", async ({ page }) => {
    await open(page, "/menu/");
    await page.getByTestId("open-all-day-breakfast--chilli-eggs").click();
    const sheet = page.getByTestId("item-sheet");
    await expect(sheet).toBeVisible();
    await expect(page).toHaveURL(/item=all-day-breakfast--chilli-eggs/);
    await expect(sheet).toContainText("Chilli Eggs");
    await expect(sheet).toContainText("$25.19");
    await expect(sheet.locator(".isheet-photo img")).toBeVisible();
    // focus stays inside the dialog
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press("Tab");
      expect(await page.evaluate(() => Boolean(document.activeElement?.closest('[data-testid="item-sheet"]')))).toBe(true);
    }
    await page.getByTestId("item-qty-plus").click();
    await page.getByTestId("item-qty-plus").click();
    await page.getByTestId("item-qty-minus").click();
    await expect(page.getByTestId("item-qty")).toHaveText("2");
    await expect(page.getByTestId("item-add")).toContainText("$50.38");
    await page.getByTestId("item-add").click();
    await expect(sheet).toBeHidden();
    await expect(page.getByTestId("cart-count")).toHaveText("2");
    await expect(page).not.toHaveURL(/item=/);

    // Escape closes; a direct link opens the item
    await page.getByTestId("signature-lunch--falafel-feast").click();
    await expect(sheet).toContainText("Falafel Feast");
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await open(page, "/menu/?item=coffee--espresso");
    await expect(page.getByTestId("item-sheet")).toContainText("Espresso");
  });

  test("the view lives in the URL and comes back on reload and Back", async ({ page }) => {
    await open(page, "/menu/");
    await page.getByTestId("menu-search").fill("egg");
    await page.getByTestId("menu-sort").selectOption("price-desc");
    await expect(page).toHaveURL(/q=egg/);
    await expect(page).toHaveURL(/sort=price-desc/);
    const before = await prices(page);
    await page.reload();
    await page.locator(READY).waitFor();
    await expect(page.getByTestId("menu-search")).toHaveValue("egg");
    await expect(page.getByTestId("menu-sort")).toHaveValue("price-desc");
    await expect.poll(() => prices(page)).toEqual(before);

    await page.locator('[data-testid="menu-flat"] .mrow-open').first().click();
    await expect(page.getByTestId("item-sheet")).toBeVisible();
    await page.goBack();
    await expect(page.getByTestId("item-sheet")).toBeHidden();
    await expect(page.getByTestId("menu-search")).toHaveValue("egg");

    await open(page, "/menu/?cat=salads");
    await expect(page.locator("#salads .mgroup-title")).toBeInViewport();
  });

  test("tablet: the sticky chip row never hides under the nav pill", async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 900 });
    await open(page, "/menu/");
    await page.mouse.wheel(0, 2400);
    await page.waitForTimeout(400);
    await page.mouse.wheel(0, -300); // scrolling up brings the pill back
    await page.waitForTimeout(700);
    const pill = page.getByTestId("nav-pill");
    if (await pill.isVisible()) {
      const p = (await pill.boundingBox())!;
      const c = (await page.getByTestId("menu-chips").boundingBox())!;
      expect(c.y).toBeGreaterThanOrEqual(p.y + p.height - 1);
    }
    const c = (await page.getByTestId("menu-chips").boundingBox())!;
    expect(c.y).toBeGreaterThanOrEqual(0);
  });

  test("phones: a sticky chip row that spies the scroll and never overflows the page; one column; a bottom sheet", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await open(page, "/menu/");
    const chips = page.getByTestId("menu-chips");
    await expect(chips).toBeVisible();
    await expect(page.getByTestId("menu-sidebar")).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    const row = chips.locator(".mchips-row");
    expect(await row.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true); // it scrolls inside itself
    await expect(chips).toHaveAttribute("data-at-start", "true");
    await expect(chips).toHaveCSS("position", "sticky");

    // (just under the sticky chip row: the search + sort row has scrolled away)
    await page.locator("#loose-leaf-teas").evaluate((el) => window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 90, behavior: "instant" }));
    const chip = page.getByTestId("chip-loose-leaf-teas");
    await expect(chip).toHaveAttribute("aria-current", "true");
    // the active chip scrolls fully into view inside the row
    await expect
      .poll(async () => {
        const box = (await chip.boundingBox())!;
        return box.x >= 0 && box.x + box.width <= 375;
      })
      .toBe(true);
    await expect(chips).not.toHaveAttribute("data-at-start", "true");
    // one column
    const first = (await page.locator("#loose-leaf-teas .mrow").nth(0).boundingBox())!;
    const second = (await page.locator("#loose-leaf-teas .mrow").nth(1).boundingBox())!;
    expect(second.y).toBeGreaterThan(first.y);
    expect(Math.abs(second.x - first.x)).toBeLessThan(1);

    // the item opens as a bottom sheet
    await page.locator("#loose-leaf-teas .mrow-open").first().click();
    const panel = page.locator(".isheet-panel");
    await expect(panel).toBeVisible();
    await expect
      .poll(async () => {
        const box = (await panel.boundingBox())!;
        return Math.round(box.y + box.height);
      })
      .toBe(812);
    expect((await panel.boundingBox())!.y).toBeGreaterThan(40);
  });

  test("phones: adding shows a bottom bar with the count and total, which opens the order", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await open(page, "/menu/");
    await expect(page.getByTestId("cart-fab")).toHaveCount(0);
    await page.locator('[data-add="all-day-breakfast--chilli-eggs"]').click(); // $25.19
    await page.locator('[data-add="all-day-breakfast--smashed-avocado"]').click(); // $26.33
    // a quiet tick on the button, no toast over the page
    await expect(page.locator('[data-add="all-day-breakfast--smashed-avocado"]')).toContainText("added");
    const bar = page.getByTestId("cart-fab");
    await expect(bar).toContainText("View order");
    await expect(bar).toContainText("2 items");
    await expect(bar).toContainText("$51.52");
    const box = (await bar.boundingBox())!;
    expect(box.width).toBeGreaterThan(330);
    expect(box.y + box.height).toBeLessThanOrEqual(812);
    await bar.click();
    await expect(page.getByTestId("cart-drawer")).toBeVisible();
    await expect(page.getByTestId("cart-total")).toHaveText("$51.52");
  });

  test("the status line says open or closed in Adelaide time", async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-11-30T08:00:00+10:30"));
    await open(page, "/menu/");
    await expect(page.getByTestId("open-status")).toHaveText("Open today · 7:30am–4pm");
    // plain text: no dot, no colour
    await expect(page.getByTestId("open-status").locator("span[class*=dot]")).toHaveCount(0);
    await page.clock.setFixedTime(new Date("2026-11-30T17:00:00+10:30"));
    await page.reload();
    await page.locator(READY).waitFor();
    await expect(page.getByTestId("open-status")).toHaveText("Closed for today · opens 7:30am tomorrow");
  });
});
