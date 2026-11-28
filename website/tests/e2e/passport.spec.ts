import { type Page, expect, test } from "@playwright/test";

const book = (page: Page) => page.getByTestId("stamps");
const stage = (page: Page) => page.getByTestId("passport-book");
/** wait until the booklet is interactive (the issue date only exists after hydration) */
const open = async (page: Page) => {
  await page.goto("/passport/");
  await expect(page.getByTestId("passport-issued")).not.toHaveText("—");
};

test.describe("Le Bon Passport: the rules", () => {
  test("eight purchases earn a free coffee; redeeming resets the passport", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" }); // the rules, without waiting for animations
    await open(page);
    const addStamp = page.getByTestId("add-stamp");
    const redeem = page.getByTestId("redeem");

    await expect(book(page)).toHaveAttribute("data-stamps", "0");
    await expect(redeem).toHaveCount(0);
    await expect(page.getByTestId("passport-status")).toHaveText("8 stamps to go.");

    for (let i = 1; i <= 7; i++) {
      await addStamp.click();
      await expect(book(page)).toHaveAttribute("data-stamps", String(i));
      await expect(redeem).toHaveCount(0);
    }
    await expect(page.getByTestId("passport-status")).toHaveText("1 stamp to go.");
    await expect(book(page).locator('[data-filled="true"]')).toHaveCount(7);

    // survives a reload
    await page.reload();
    await expect(book(page)).toHaveAttribute("data-stamps", "7");

    await addStamp.click();
    await expect(book(page)).toHaveAttribute("data-stamps", "8");
    await expect(page.getByTestId("passport-status")).toHaveText("Your free coffee is ready.");
    await expect(redeem).toBeEnabled();
    await expect(addStamp).toBeDisabled(); // a full passport can't take a ninth stamp

    await redeem.click();
    await expect(book(page)).toHaveAttribute("data-stamps", "0");
    await expect(book(page).locator('[data-filled="true"]')).toHaveCount(0);
    await expect(page.getByTestId("redeemed-count")).toHaveText("Free coffees redeemed: 1");
    await expect(redeem).toHaveCount(0);
    await expect(addStamp).toBeEnabled();

    await page.reload();
    await expect(book(page)).toHaveAttribute("data-stamps", "0");
    await expect(page.getByTestId("redeemed-count")).toHaveText("Free coffees redeemed: 1");
  });
});

test.describe("Le Bon Passport: the booklet", () => {
  test("desktop: the cover is closed, and opens in 3D as the page scrolls", async ({ page }) => {
    await open(page);
    await expect(page.locator("h1")).toContainText("Eight stamps, a free coffee.");
    await expect(stage(page)).not.toHaveAttribute("data-open", "true");
    await expect(book(page)).toHaveAttribute("data-spread", "-1");
    await expect(page.locator('[data-face="-1R"]')).toContainText("Le Bon");
    await expect(page.locator('[data-face="-1R"]')).toContainText("Passport");
    await expect(page.locator('[data-face="0L"]')).toHaveAttribute("inert", ""); // the identity page is on the back of the cover

    await page.mouse.wheel(0, 160);
    await expect(stage(page)).toHaveAttribute("data-open", "true");
    await expect(book(page)).toHaveAttribute("data-spread", "0");
    await expect(page.locator(".pleaf").last()).toHaveAttribute("data-flipped", "true");
    // the cover really turned over: its transform ends at a 180 degree flip
    await expect.poll(() => page.locator(".pleaf").last().evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m11)).toBeCloseTo(-1, 2);
    await expect(page.getByTestId("holder-input")).toBeVisible();
    await expect(page.locator('[data-face="0R"]')).toContainText("Entry requirements");
    await expect(page.locator('[data-face="0R"]')).toContainText("One purchase = one stamp.");
    await expect(page.locator('[data-face="0R"]')).toContainText("Proposed");
  });

  test("phones: a tap on Open your passport opens it, one page at a time, with swipe-free arrows", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await open(page);
    await page.mouse.wheel(0, 200);
    await expect(stage(page)).not.toHaveAttribute("data-open", "true"); // scrolling doesn't open it on a phone
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.getByTestId("open-passport").click();
    await expect(stage(page)).toHaveAttribute("data-open", "true");
    await expect(page.getByTestId("page-label")).toHaveText("Identity");
    await expect(page.getByTestId("holder-input")).toBeInViewport();
    await page.getByTestId("page-next").click();
    await expect(page.getByTestId("page-label")).toHaveText("Entry requirements");
    await page.getByTestId("page-next").click();
    await expect(page.getByTestId("page-label")).toHaveText("Stamp page 1");
    await page.getByTestId("page-prev").click();
    await page.getByTestId("page-prev").click();
    await page.getByTestId("page-prev").click();
    await expect(page.getByTestId("page-label")).toHaveText("Cover");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });

  test("the holder's name prints on the identity page and in the machine-readable line", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page);
    await expect(page.getByTestId("mrz")).toContainText("P<LEBON<<<<<<");
    await page.getByTestId("holder-input").fill("Rima Haddad");
    await expect(page.getByTestId("mrz")).toContainText("P<LEBON<<RIMA<HADDAD<<<<");
    await expect(page.getByTestId("holder-input")).toHaveCSS("text-transform", "uppercase");
    expect(await page.getByTestId("holder-input").evaluate((el) => getComputedStyle(el).fontFamily)).toMatch(/Courier|monospace/);
    await expect(page.getByTestId("passport-number")).toHaveText(/^LB-\d{4}-\d{4}$/);
    await expect(page.getByTestId("passport-issued")).toHaveText(/^\d{2} [A-Z]{3} \d{4}$/);
    await expect(page.locator('[data-face="0L"]')).toContainText("DERNANCOURT, SA");
    await page.reload();
    await expect(page.getByTestId("holder-input")).toHaveValue("Rima Haddad");
    await expect(page.getByTestId("mrz")).toContainText("RIMA<HADDAD");
  });

  test("one purchase = one stamp (a double click is still one), each a different visa stamp", async ({ page }) => {
    await open(page);
    await page.getByTestId("add-stamp").dblclick();
    await expect(book(page)).toHaveAttribute("data-stamps", "1");
    await expect(book(page)).toHaveAttribute("data-spread", "1"); // it turned to the first stamp page
    const first = page.getByTestId("stamp-1");
    await expect(first).toBeVisible();
    await expect(first).toContainText("FLAT WHITE");
    await expect(first).toContainText("DERNANCOURT");
    await expect(first).toContainText(/\d{2} [A-Z]{3}/);
    await page.waitForTimeout(1400);
    await expect(book(page)).toHaveAttribute("data-stamps", "1"); // still one

    await page.getByTestId("add-stamp").click();
    await page.getByTestId("add-stamp").click();
    await expect(book(page)).toHaveAttribute("data-stamps", "3");
    const looks = [];
    for (const n of [1, 2, 3]) {
      looks.push(
        await page
          .getByTestId(`stamp-${n}`)
          .evaluate((el) => ({ shape: (el as HTMLElement).dataset.shape, rot: parseFloat(getComputedStyle(el).getPropertyValue("--rot")), ink: getComputedStyle(el).color })),
      );
    }
    expect(looks.map((l) => l.shape)).toEqual(["circle", "rect", "octagon"]);
    for (const look of looks) expect(Math.abs(look.rot)).toBeLessThanOrEqual(12);
    expect(["rgb(20, 39, 58)", "rgb(47, 110, 153)", "rgb(168, 72, 63)"]).toEqual(expect.arrayContaining(looks.map((l) => l.ink)));
    // Undo takes the last one back
    await page.getByTestId("undo-stamp").click();
    await expect(book(page)).toHaveAttribute("data-stamps", "2");
  });

  test("the pages turn when a spread is full, and the arrows page through", async ({ page }) => {
    await open(page);
    for (let i = 1; i <= 4; i++) {
      await page.getByTestId("add-stamp").click();
      await expect(book(page)).toHaveAttribute("data-stamps", String(i));
    }
    await expect(book(page)).toHaveAttribute("data-spread", "2"); // pages 1-2 are full: on to 3-4
    await expect(page.getByTestId("page-label")).toHaveText("Stamp pages 3–4");
    await expect(page.locator(".pleaf[data-flipped]")).toHaveCount(3);
    await page.getByTestId("page-prev").click();
    await expect(book(page)).toHaveAttribute("data-spread", "1");
    await expect(page.locator('.pface[data-shown] [data-filled="true"]')).toHaveCount(4);
    await page.getByTestId("page-prev").click();
    await expect(page.getByTestId("page-label")).toHaveText("Identity");
    await page.getByTestId("page-next").click();
    await page.getByTestId("page-next").click();
    await expect(page.getByTestId("page-next")).toBeDisabled();
  });

  test("eight stamps slide out the boarding pass; Redeem tears the stub and starts a fresh passport", async ({ page }) => {
    await open(page);
    await page.getByTestId("open-passport").click();
    await page.getByTestId("holder-input").fill("Rima");
    await page.getByTestId("load-seven").click();
    await expect(book(page)).toHaveAttribute("data-stamps", "7");
    await expect(page.getByTestId("ticket")).toHaveCount(0);
    await page.getByTestId("add-stamp").click();
    await expect(book(page)).toHaveAttribute("data-stamps", "8");
    const ticket = page.getByTestId("ticket");
    await expect(ticket).toBeVisible();
    await expect(ticket).toContainText("Free coffee");
    await expect(ticket).toContainText("Your stamps");
    await expect(ticket).toContainText("Your table");
    await expect(ticket).toContainText("GateCounter");
    await expect(ticket).toContainText("SeatAny");
    await expect(ticket).toContainText("Rima");
    await expect(ticket.locator(".pticket-barcode")).toBeVisible();

    await page.getByTestId("redeem").click();
    await expect(ticket).toHaveAttribute("data-torn", "true"); // the stub is tearing off
    await expect(page.getByTestId("redeem-message")).toHaveText("Enjoy. A fresh passport is ready.");
    await expect(ticket).toHaveCount(0);
    await expect(book(page)).toHaveAttribute("data-stamps", "0");
    await expect(book(page)).toHaveAttribute("data-spread", "1"); // flipped back to the first stamp pages
    await expect(page.getByTestId("redeemed-count")).toHaveText("Free coffees redeemed: 1");

    await page.getByTestId("reset-passport").click();
    await expect(page.getByTestId("redeemed-count")).toHaveText("Free coffees redeemed: 0");
  });

  test("reduced motion: the passport is already open and nothing animates", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page);
    await expect(stage(page)).toHaveAttribute("data-open", "true");
    await expect(page.getByTestId("open-passport")).toHaveCount(0);
    await expect(page.getByTestId("holder-input")).toBeVisible();
    expect(await page.locator(".pleaf").first().evaluate((el) => getComputedStyle(el).transitionDuration)).toBe("0s");
    await expect(page.locator(".pcover-sheen")).toBeHidden();
    await page.getByTestId("add-stamp").click();
    await expect(book(page)).toHaveAttribute("data-stamps", "1");
    await expect(page.locator(".pstamper")).toHaveCount(0);
    expect(await page.getByTestId("stamp-1").evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
  });

  test("how it works, five questions and the quiet terms line", async ({ page }) => {
    await open(page);
    await expect(page.locator(".pp-steps li")).toHaveCount(3);
    await expect(page.getByTestId("faq-item")).toHaveCount(5);
    const first = page.getByTestId("faq-item").first();
    await expect(first.locator("p")).toBeHidden();
    await first.locator("summary").click();
    await expect(first.locator("p")).toContainText("One purchase = one stamp");
    await expect(page.locator(".pp-terms")).toContainText("Proposed programme. Terms to be confirmed with Le Bon.");
    await expect(page.locator(".ptools-note")).toContainText("saved in this browser only");
  });
});

test.describe("demo account", () => {
  test("sign up, log out, log in", async ({ page }) => {
    await page.goto("/signup/");
    await page.getByTestId("signup-submit").click();
    await expect(page.getByTestId("error-name")).toBeVisible();
    await expect(page.getByTestId("error-email")).toBeVisible();
    await expect(page.getByTestId("error-password")).toBeVisible();

    await page.getByLabel("Your name").fill("Jomana Test");
    await page.getByLabel("Email").fill("jomana@example.com");
    await page.getByLabel("Password").fill("demo-pass-123");
    await page.getByTestId("signup-submit").click();
    await expect(page.getByTestId("signup-welcome")).toBeVisible({ timeout: 8000 });
    await page.getByTestId("signup-continue").click();
    await expect(page).toHaveURL(/\/passport\/?$/, { timeout: 8000 });
    await page.goto("/login/");
    await expect(page.getByTestId("account-panel")).toContainText("Hello, Jomana.");

    // the password itself is never stored
    const stored = await page.evaluate(() => localStorage.getItem("lebon.users.v1") ?? "");
    expect(stored).not.toContain("demo-pass-123");

    await page.getByTestId("log-out").click();
    await page.goto("/login/");
    await page.getByLabel("Email").fill("jomana@example.com");
    await page.getByLabel("Password").fill("wrong-password");
    await page.getByTestId("login-submit").click();
    await expect(page.getByTestId("error-form")).toBeVisible();

    await page.getByLabel("Password").fill("demo-pass-123");
    await page.getByTestId("login-submit").click();
    await expect(page).toHaveURL(/\/passport\/?$/, { timeout: 8000 });

    // the passport is made out to the account's name
    await expect(page.getByTestId("holder-input")).toHaveValue("Jomana Test");
    await expect(page.getByTestId("mrz")).toContainText("JOMANA<TEST");
  });
});
