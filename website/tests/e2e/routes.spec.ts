import { expect, test } from "@playwright/test";

const routes = ["/", "/menu/", "/book/", "/book/?type=function", "/book/?type=catering", "/passport/", "/about/", "/visit/", "/login/", "/signup/", "/account/"];

for (const route of routes) {
  test(`${route} loads with no console errors, failed requests or sideways scroll`, async ({ page }) => {
    const problems: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") problems.push(`console: ${message.text()}`);
    });
    page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
    page.on("response", (response) => {
      if (response.status() >= 400) problems.push(`${response.status()} ${response.url()}`);
    });
    page.on("requestfailed", (request) => {
      // a navigation away cancels in-flight prefetches; that is not a failure
      if (request.failure()?.errorText !== "net::ERR_ABORTED") problems.push(`failed: ${request.url()}`);
    });

    for (const width of [1440, 768, 375]) {
      await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
      await page.goto(route, { waitUntil: "networkidle" });
      await expect(page.locator("h1")).toHaveCount(1);
      // walk the page so lazy images are requested too
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 700) {
          window.scrollTo(0, y);
          await new Promise((resolve) => setTimeout(resolve, 60));
        }
      });
      await page.waitForLoadState("networkidle");
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(0);
    }
    expect(problems).toEqual([]);
  });
}

test("phones: on every page the logo is on the left, the cart on the right (44px), and the nav pill floats at the bottom with five text links", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  for (const route of routes) {
    await page.goto(route);
    const logo = (await page.locator(".site-logo").first().boundingBox())!;
    const cart = (await page.getByTestId("cart-button").first().boundingBox())!;
    expect(logo.x, route).toBeLessThan(60);
    expect(Math.round(cart.width), route).toBe(44);
    expect(Math.round(cart.height), route).toBe(44);
    expect(375 - (cart.x + cart.width), route).toBeLessThan(28); // against the right edge
    const pill = page.getByTestId("nav-pill");
    await expect(pill.locator(".nav-item"), route).toHaveText(["Menu", "Book", "Passport", "About", "Visit"]);
    const box = (await pill.boundingBox())!;
    expect(box.y + box.height, route).toBeGreaterThan(812 - 60); // at the bottom of the screen
    expect(box.x, route).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, route).toBeLessThanOrEqual(375);
  }
});

test("the nav pill: text labels, the current page filled, hides on scroll down and comes back on scroll up", async ({ page }) => {
  await page.goto("/menu/");
  const pill = page.getByTestId("nav-pill");
  await expect(pill.locator(".nav-item")).toHaveText(["Menu", "Book", "Passport", "About", "Visit"]);
  await expect(pill.locator('[aria-current="page"]')).toHaveText("Menu");
  await expect(pill.locator('[aria-current="page"]')).toHaveCSS("color", "rgb(255, 255, 255)");
  await page.mouse.move(5, 500);
  for (let i = 0; i < 6; i++) await page.mouse.wheel(0, 300);
  await expect(pill).toHaveAttribute("data-hidden", "true");
  await page.mouse.wheel(0, -200);
  await expect(pill).toHaveAttribute("data-hidden", "false");
});

test("the header never covers content: it scrolls away with the page", async ({ page }) => {
  await page.goto("/menu/");
  const header = page.locator(".site-header");
  expect(["static", "relative"]).toContain(await header.evaluate((el) => getComputedStyle(el).position)); // in the flow, never fixed or sticky
  await page.evaluate(() => window.scrollTo(0, 1200));
  await expect(header).not.toBeInViewport();
});

test("metadata and structured data are present", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/Le Bon Coffee House & Bar/);
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /og\.jpg/);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? "{}");
  expect(jsonLd["@type"]).toBe("CafeOrCoffeeShop");
  expect(jsonLd.telephone).toBe("0451 111 440");
  expect(jsonLd.address.postalCode).toBe("5075");
});
