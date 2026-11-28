import { expect, test } from "@playwright/test";

test.describe("visit: the page ends calmly", () => {
  test("How to spot us is gone, with no card, carousel or link left to it", async ({ page }) => {
    await page.goto("/visit/");
    await expect(page.getByText("How to spot us")).toHaveCount(0);
    await expect(page.getByTestId("spot-cards")).toHaveCount(0);
    await expect(page.locator(".vcard, .vcards")).toHaveCount(0);
    await expect(page.locator('a[href*="spot"]')).toHaveCount(0);
  });

  test("phone: at the end of the page the nav pill covers no text and no button", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/visit/");
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    // a small scroll up brings the pill back: check it in its shown state
    await page.mouse.wheel(0, -40);
    await page.waitForTimeout(600);
    const overlaps = await page.evaluate(() => {
      const pill = document.querySelector(".nav-pill");
      if (!pill || getComputedStyle(pill).display === "none") return [];
      const p = pill.getBoundingClientRect();
      const hit = (r: DOMRect) => r.width > 0 && r.left < p.right && r.right > p.left && r.top < p.bottom && r.bottom > p.top;
      const targets = [...document.querySelectorAll("footer a, footer p, footer li, footer h2, footer address, .vstrip a, .vstrip p, footer [aria-hidden='true'] text")];
      return targets.filter((el) => hit(el.getBoundingClientRect())).map((el) => el.textContent?.trim().slice(0, 40));
    });
    expect(overlaps).toEqual([]);
  });

  test("the Uber Eats button: Order on + the white Uber Eats wordmark + ↗, navy, outlined on the band; the same button on the menu", async ({ page }) => {
    for (const [route, id, onDark] of [["/visit/", "visit-uber", true], ["/menu/", "uber-link", false]] as const) {
      await page.goto(route);
      const btn = page.getByTestId(id);
      await expect(btn).toHaveAttribute("aria-label", "Order on Uber Eats");
      await expect(btn).toHaveAttribute("target", "_blank");
      await expect(btn).toHaveAttribute("rel", /noopener/);
      await expect(btn).toHaveAttribute("href", /ubereats\.com/);
      const logo = btn.locator("svg.ubereats-logo");
      await expect(logo).toHaveAttribute("aria-label", "Uber Eats");
      for (const fill of await logo.locator("path").evaluateAll((ps) => ps.map((x) => x.getAttribute("fill")))) expect(fill).toBe("#ffffff");
      const m = await btn.evaluate((el) => {
        const cs = getComputedStyle(el);
        const label = el.querySelector("span")!;
        const ls = getComputedStyle(label);
        const c = document.createElement("canvas").getContext("2d")!;
        c.font = `${ls.fontWeight} ${ls.fontSize} ${ls.fontFamily}`;
        const cap = c.measureText("H").actualBoundingBoxAscent;
        const logo = el.querySelector("svg")!.getBoundingClientRect();
        const box = el.getBoundingClientRect();
        return { bg: cs.backgroundColor, shadow: cs.boxShadow, cap, logoH: logo.height, height: box.height, off: logo.top + logo.height / 2 - (box.top + box.height / 2) };
      });
      expect(m.bg).toBe("rgb(20, 39, 58)");
      // the wordmark is ~1.4x the label's cap height, vertically centred, in a button at least 48px tall
      expect(m.logoH / m.cap).toBeGreaterThanOrEqual(1.3);
      expect(m.logoH / m.cap).toBeLessThanOrEqual(1.5);
      expect(Math.abs(m.off)).toBeLessThan(1);
      expect(m.height).toBeGreaterThanOrEqual(48);
      await expect(btn.locator("svg").last()).toBeVisible(); // the arrow stays
      if (onDark) expect(m.shadow).toContain("inset");
      else expect(m.shadow).toBe("none");
    }
  });

  test("the band: a fine paper grain (no terrazzo) under 20 KB, no animation; its text stays AA", async ({ page, request }) => {
    await page.goto("/visit/");
    const bg = await page.locator(".vstrip").evaluate((el) => {
      const cs = getComputedStyle(el, "::before");
      return { image: cs.backgroundImage, animation: cs.animationName, opacity: Number(cs.opacity) };
    });
    expect(bg.image).toContain("grain.svg");
    expect(bg.image).not.toContain("terrazzo");
    expect(bg.animation).toBe("none");
    expect(bg.opacity).toBeLessThan(0.3);
    const svg = await (await request.get("/textures/grain.svg")).text();
    expect(svg.length).toBeLessThanOrEqual(20 * 1024);
    expect(svg).toContain("feTurbulence");
    // white text on the band, even over the lightest grain (the navy lifted by the grain's full opacity)
    const lum = (r: number, g: number, b: number) =>
      [r, g, b].map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
    const mix = (a: number, b: number) => Math.round(a + (b - a) * bg.opacity);
    const lightest = lum(mix(20, 246), mix(39, 243), mix(58, 236));
    expect((1 + 0.05) / (lightest + 0.05)).toBeGreaterThanOrEqual(4.5);
  });
});

test.describe("visit: hours", () => {
  test("today is plain bold text, not a pill", async ({ page }) => {
    await page.goto("/visit/");
    const today = page.locator(".vhours-today");
    await expect(today).toHaveText("Today");
    expect(await today.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgba(0, 0, 0, 0)");
    expect(Number(await today.evaluate((el) => getComputedStyle(el).fontWeight))).toBeGreaterThanOrEqual(700);
  });
});

test.describe("passport: Add to Apple Wallet (UI only)", () => {
  test("the badge opens a pass preview; Add says the pass is coming soon; Esc closes and focus returns", async ({ page }) => {
    await page.goto("/passport/");
    const badge = page.getByTestId("wallet-badge");
    await badge.click();
    const dialog = page.getByRole("dialog", { name: "Your Le Bon pass" });
    await expect(dialog).toBeVisible();
    await expect(page.getByTestId("wallet-stamps")).toHaveText(/^\d\/8$/);
    await expect(page.getByTestId("wallet-add")).toBeFocused();
    await page.getByTestId("wallet-add").click();
    await expect(page.getByTestId("wallet-toast")).toHaveText("Apple Wallet pass coming soon.");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(badge).toBeFocused();
  });
});

test.describe("book: the scene moves when the tab changes", () => {
  test("changing tab slides the new scene in; the first paint does not animate", async ({ page }) => {
    await page.goto("/book/");
    await expect(page.locator(".bk-swap")).toHaveCount(0);
    await page.getByTestId("book-tab-catering").click();
    await expect(page.locator(".bk-swap")).toHaveCount(1);
    await expect(page.getByTestId("platter-scene")).toBeVisible();
  });
});
