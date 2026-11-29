import { type Page, expect, test } from "@playwright/test";

const signUp = async (page: Page, name = "Rima Haddad", email = "rima@example.com") => {
  await page.goto("/signup/");
  await page.locator("[data-testid=signup-form][data-ready]").waitFor();
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("demo-pass-123");
  await page.getByTestId("signup-submit").click();
  await expect(page.getByTestId("signup-welcome")).toBeVisible({ timeout: 8000 });
  await page.getByTestId("signup-continue").click();
  await expect(page).toHaveURL(/\/passport\/?$/, { timeout: 8000 });
};

test.describe("header + account", () => {
  test("signed out: a Sign in pill next to the cart, no person icon in the nav pill", async ({ page }) => {
    await page.goto("/menu/");
    const signin = page.getByTestId("account-signin");
    await expect(signin).toHaveText("Sign in");
    await expect(signin).toHaveAttribute("href", /\/login\/?$/);
    await expect(page.locator(".nav-pill .nav-item")).toHaveCount(5);
    await expect(page.locator('.nav-pill a[href*="login"]')).toHaveCount(0);
    // the logo is about 1.5x on desktop and sits level with the pill and the cart
    const logo = (await page.locator(".site-logo").boundingBox())!;
    const pill = (await page.locator(".nav-pill").boundingBox())!;
    expect(logo.width).toBeGreaterThan(185);
    expect(logo.width).toBeLessThan(215);
    expect(Math.abs(logo.y + logo.height / 2 - (pill.y + pill.height / 2))).toBeLessThan(8);
  });

  test("the account dropdown: initials, first name, keyboard, outside click, Esc, sign out", async ({ page }) => {
    await signUp(page);
    const button = page.getByTestId("account-button");
    await expect(button).toContainText("RH");
    await expect(button).toContainText("Rima");
    await expect(page.getByTestId("account-signin")).toHaveCount(0);

    // open with the keyboard; arrows move through the items
    await button.focus();
    await page.keyboard.press("Enter");
    const menu = page.getByTestId("account-menu");
    await expect(menu).toBeVisible();
    await expect(menu.getByRole("menuitem")).toHaveText(["Profile", "My Passport", "My bookings", "Sign out"]);
    await expect(page.getByTestId("account-profile")).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByTestId("account-passport")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(button).toBeFocused();

    // a click outside closes it
    await button.click();
    await expect(menu).toBeVisible();
    await page.mouse.click(5, 400);
    await expect(menu).toBeHidden();

    // Profile goes to /account
    await button.click();
    await page.getByTestId("account-profile").click();
    await expect(page).toHaveURL(/\/account\/?$/);

    // sign out
    await page.getByTestId("account-button").click();
    await page.getByTestId("account-signout").click();
    await expect(page.getByTestId("account-signin")).toBeVisible();
    await expect(page.getByTestId("account-button")).toHaveCount(0);
  });

  test("/account edits the profile and keeps it", async ({ page }) => {
    await signUp(page, "Jomana Test", "jomana@example.com");
    await page.goto("/account/");
    const form = page.getByTestId("profile-form");
    await form.getByLabel("Name").fill("Jomana Haddad");
    await form.getByLabel("Phone").fill("0412 345 678");
    await form.getByLabel("Birthday").fill("1990-03-14");
    await page.getByTestId("profile-save").click();
    await expect(page.getByTestId("profile-saved")).toHaveText("Saved.");
    await expect(page.getByTestId("account-button")).toContainText("JH");
    await page.reload();
    await expect(form.getByLabel("Name")).toHaveValue("Jomana Haddad");
    await expect(form.getByLabel("Phone")).toHaveValue("0412 345 678");
    await expect(form.getByLabel("Birthday")).toHaveValue("1990-03-14");
  });

  test("phones: the Sign in pill is an icon, next to the cart and the menu", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/");
    const signin = page.getByTestId("account-signin");
    await expect(signin.locator(".account-signin-label")).toBeHidden();
    const box = (await signin.boundingBox())!;
    expect(Math.round(box.width)).toBe(44);
    expect(Math.round(box.height)).toBe(44);
  });
});

test.describe("/login: Le Bon Guest Book", () => {
  /** a demo account on this device, signed out again; then /login with the form ready */
  const account = async (page: Page, email: string, name = "Nadia Karam") => {
    await page.goto("/signup/");
    await page.locator("[data-testid=signup-form][data-ready]").waitFor();
    await page.getByLabel("Your name").fill(name);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("demo-pass-123");
    await page.getByTestId("signup-submit").click();
    await expect(page.getByTestId("signup-welcome")).toBeVisible({ timeout: 8000 });
    await page.evaluate(() => localStorage.removeItem("lebon.session.v1"));
    await page.goto("/login/");
    await page.locator("[data-testid=login-form][data-ready]").waitFor();
  };
  const book = (page: Page) => page.getByTestId("guestbook");
  const opened = (page: Page) => expect(book(page)).toHaveAttribute("data-state", "open", { timeout: 4000 });
  const line = (page: Page, key: string) => book(page).locator(`[data-line="${key}"] .gb-text`);
  const sealOf = (page: Page) => page.getByTestId("gb-seal").locator(".seal").getAttribute("data-seal");

  test("on load the book lies closed (navy linen, the logo debossed in gold, a band, a ribbon), then the band slips off and the cover swings open to the spread", async ({ page }) => {
    // every state the book goes through, recorded from the first paint
    await page.addInitScript(() => {
      const seen: string[] = [];
      (window as unknown as { __states: string[] }).__states = seen;
      new MutationObserver(() => {
        const state = document.querySelector("[data-testid=guestbook]")?.getAttribute("data-state");
        if (state && seen.at(-1) !== state) seen.push(state);
      }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-state"] });
    });
    await page.goto("/login/");
    for (const part of ["guestbook-cover", "guestbook-band", "guestbook-ribbon", "guestbook-spine", "guestbook-left", "guestbook-page"]) await expect(page.getByTestId(part)).toHaveCount(1);
    const logo = page.getByTestId("guestbook-cover").locator(".gb-cover-logo");
    expect(await logo.evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).maskImage || getComputedStyle(el).webkitMaskImage])).toEqual(["rgb(217, 196, 143)", expect.stringContaining("logo.svg")]);
    expect(await page.getByTestId("guestbook-cover").evaluate((el) => getComputedStyle(el).transitionDuration)).toContain("0.9s");
    await opened(page);
    expect(await page.evaluate(() => (window as unknown as { __states: string[] }).__states)).toEqual(["closed", "band", "opening", "open"]);
    await expect(page.getByTestId("guestbook-cover")).toBeHidden();
    // the spread: the title, the heading, the line and the bookmark tabs on the left; the fields on the right
    const left = page.getByTestId("guestbook-left");
    await expect(left.locator(".gb-head")).toHaveText("LE BON · GUEST BOOK");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Welcome back.");
    await expect(left.locator(".gb-lede")).toHaveText("Sign in to collect your stamps and keep your favourites.");
    await expect(left.getByRole("tab")).toHaveText(["Sign in", "Create account"]);
    await expect(page.getByTestId("guestbook-page").getByLabel("Email")).toBeVisible();
    await expect(page.getByTestId("login-submit")).toHaveText("Sign in");
    // no standing figure, a small pen (no hand), and no separate form block under the book
    await expect(page.locator(".gb-writer, use[href*='S1-'], use[href*='hand-pen']")).toHaveCount(0);
    await expect(page.getByTestId("gb-pen").locator("svg")).toHaveCount(1);
    await expect(page.locator(".login-form, .login-grid")).toHaveCount(0);
    expect(await page.locator("main").evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(169, 204, 227)");
  });

  test("a tap opens it at once; reduced motion: open from the start", async ({ page, browser }) => {
    await page.goto("/login/");
    await expect(book(page)).toHaveAttribute("data-state", "closed");
    await page.getByTestId("guestbook").click({ position: { x: 60, y: 60 } });
    await expect(book(page)).toHaveAttribute("data-state", "open", { timeout: 800 }); // well before the 1.75s it takes on its own
    const context = await browser.newContext({ reducedMotion: "reduce" });
    const calm = await context.newPage();
    await calm.goto("/login/");
    await expect(calm.getByTestId("guestbook")).toHaveAttribute("data-state", "open");
    await expect(calm.getByTestId("guestbook-cover")).toBeHidden();
    await expect(calm.getByTestId("gb-pen")).toBeHidden();
    await context.close();
  });

  test("the fields are real inputs on ruled lines, written in the handwriting font; the pen follows the text; a password shows dots and a padlock in the margin", async ({ page }) => {
    await page.goto("/login/");
    await page.locator("[data-testid=login-form][data-ready]").waitFor();
    await opened(page);
    const email = page.getByLabel("Email");
    expect(await email.evaluate((el) => [el.tagName, (el as HTMLInputElement).type, el.getAttribute("autocomplete")])).toEqual(["INPUT", "email", "email"]);
    expect(await page.getByLabel("Password").evaluate((el) => [(el as HTMLInputElement).type, el.getAttribute("autocomplete")])).toEqual(["password", "current-password"]);
    expect(await email.evaluate((el) => getComputedStyle(el).fontFamily.toLowerCase())).toContain("caveat");
    await email.pressSequentially("nadia");
    const nib = async () => {
      const pen = (await page.getByTestId("gb-pen").boundingBox())!;
      return pen.x + pen.width * 0.04;
    };
    await page.waitForTimeout(200);
    const at5 = await nib();
    await email.pressSequentially("@example.com");
    await page.waitForTimeout(200);
    expect(await nib()).toBeGreaterThan(at5 + 60);
    await expect(page.getByTestId("gb-pen")).toHaveAttribute("data-at", "field:email");
    await expect(page.getByTestId("gb-padlock")).toHaveCount(0);
    await page.getByLabel("Password").pressSequentially("secret-pass");
    await expect(page.getByTestId("gb-padlock")).toHaveCount(1);
    await expect(page.getByTestId("gb-pen")).toHaveAttribute("data-at", "field:password");
    // the password is only ever in its own field
    expect(await book(page).innerHTML()).not.toContain("secret");
    // the keyboard: the tabs, then the fields, then the stamp
    await page.getByTestId("tab-login").focus();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(email).toBeFocused();
  });

  test("a wrong password: the line is scribbled out, 'try again' handwritten, the plain error; the fields keep their values", async ({ page }) => {
    await account(page, "wrong@example.com");
    await page.getByLabel("Email").fill("wrong@example.com");
    await page.getByLabel("Password").fill("not-the-password");
    await page.getByTestId("login-submit").click();
    const error = page.getByTestId("error-form");
    await expect(error).toContainText("don't match");
    await expect(page.getByTestId("gb-scribble")).toHaveCount(1);
    await expect(line(page, "again")).toHaveText("try again");
    await expect(page.getByLabel("Email")).toHaveValue("wrong@example.com");
    await expect(page.getByLabel("Password")).toHaveValue("not-the-password");
    const [r, , b] = (await error.evaluate((el) => getComputedStyle(el).color)).match(/\d+/g)!.map(Number);
    expect(b).toBeGreaterThan(r); // the navy text colour, not red
    await expect(page).toHaveURL(/\/login\/?$/);
    await page.getByLabel("Email").pressSequentially("x");
    await expect(page.getByTestId("gb-scribble")).toHaveCount(0);
    await expect(line(page, "again")).toHaveCount(0);
  });

  test("sign in: the email is underlined, 'Welcome back' and a tiny cup are written, the page turns, then /passport", async ({ page }) => {
    await account(page, "nadia@example.com");
    await page.getByLabel("Email").fill("nadia@example.com");
    await page.getByLabel("Password").fill("demo-pass-123");
    const started = Date.now();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("gb-underline")).toHaveCount(1);
    await expect(line(page, "hello")).toHaveText("Welcome back", { timeout: 2000 });
    await expect(page.getByTestId("gb-cup")).toHaveCount(1);
    await expect(page.getByTestId("gb-leaf")).toHaveCount(1, { timeout: 2000 });
    await expect(page.getByTestId("login-status")).toHaveText("Signed in. Welcome back, Nadia.");
    await expect(page).toHaveURL(/\/passport\/?$/, { timeout: 5000 });
    expect(Date.now() - started).toBeLessThan(3600);
  });

  test("a tap anywhere skips to the redirect; a same-site ?next= is honoured", async ({ page }) => {
    await account(page, "skip@example.com");
    await page.goto("/login/?next=/account/");
    await page.locator("[data-testid=login-form][data-ready]").waitFor();
    await page.getByLabel("Email").fill("skip@example.com");
    await page.getByLabel("Password").fill("demo-pass-123");
    const started = Date.now();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("gb-underline")).toHaveCount(1);
    await page.mouse.click(40, 500);
    await expect(page).toHaveURL(/\/account\/?$/, { timeout: 4000 });
    expect(Date.now() - started).toBeLessThan(1700);
  });

  test("create account: 'Sign the book.'; the stamp signs it: a fresh page, the name, 'Member since', a flourish and the seal in ink; the wallet step; /passport shows 1 of 8", async ({ page }) => {
    await page.goto("/login/");
    await page.locator("[data-testid=login-form][data-ready]").waitFor();
    await page.getByTestId("tab-signup").click();
    await expect(page).toHaveURL(/\/signup\/?$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign the book.");
    await page.getByLabel("Your name").fill("Rima Haddad");
    await page.getByLabel("Email").fill("rima.new@example.com");
    await page.getByLabel("Password").fill("demo-pass-123");
    const stamp = page.getByTestId("signup-submit");
    await expect(stamp).toHaveText("Sign the book");
    await stamp.click();
    await expect(page.getByTestId("gb-leaf")).toHaveCount(1);
    await expect(line(page, "member")).toHaveText("Rima Haddad", { timeout: 3000 });
    await expect(line(page, "since")).toHaveText(/^Member since \d{1,2} [A-Z][a-z]+ \d{4}$/, { timeout: 3000 });
    await expect(page.getByTestId("gb-flourish")).toHaveCount(1, { timeout: 3000 });
    await expect(page.getByTestId("gb-seal").locator(".seal")).toHaveAttribute("data-seal", /-RH$/, { timeout: 3000 });
    expect(await page.getByTestId("gb-seal").locator(".seal-line").first().evaluate((el) => getComputedStyle(el).animationName)).toBe("seal-draw");
    const seal = await sealOf(page);
    await expect(page.getByTestId("signup-welcome")).toBeVisible({ timeout: 5000 });
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("lebon.passport.v1") ?? "{}").stamps)).toBe(1);
    await expect(page.getByTestId("account-button").locator(".seal")).toHaveAttribute("data-seal", seal!);
    await page.getByTestId("signup-continue").click();
    await expect(page).toHaveURL(/\/passport\/?$/);
    await expect(page.getByTestId("passport-status")).toHaveText("7 stamps to go.");
  });

  test("create account from the keyboard: Enter in a field", async ({ page }) => {
    await page.goto("/signup/");
    await page.locator("[data-testid=signup-form][data-ready]").waitFor();
    await page.getByLabel("Your name").fill("Key Tester");
    await page.getByLabel("Email").fill("key@example.com");
    await page.getByLabel("Password").fill("demo-pass-123");
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("signup-welcome")).toBeVisible({ timeout: 6000 });
  });

  test("the seal travels: the wallet pass preview shows it; signed in, the book shows their page", async ({ page }) => {
    await account(page, "wallet@example.com", "Rima Haddad");
    await page.getByLabel("Email").fill("wallet@example.com");
    await page.getByLabel("Password").fill("demo-pass-123");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/passport\/?$/, { timeout: 5000 });
    await page.goto("/login/");
    await page.locator("[data-testid=account-panel]").waitFor();
    await expect(page.getByTestId("account-panel")).toContainText("Hello, Rima.");
    await expect(line(page, "member")).toHaveText("Rima Haddad");
    expect(await sealOf(page)).toMatch(/-RH$/);
    await page.locator(".wallet-badge").first().click();
    await expect(page.getByTestId("wallet-pass").locator(".wpass-seal .seal")).toHaveAttribute("data-seal", /-RH$/);
  });

  for (const [width, height] of [
    [1440, 900],
    [1366, 768],
  ]) {
    test(`${width}x${height}: the spread centred, about 900px, clear of the nav; the heading, the tabs and the first field on the first screen`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      for (const route of ["/login/", "/signup/"]) {
        await page.goto(route);
        await page.locator("form[data-ready]").waitFor();
        await opened(page);
        await page.waitForTimeout(950);
        const pages = (await page.locator(".gb-pages").boundingBox())!;
        expect(Math.abs(pages.x + pages.width / 2 - width / 2)).toBeLessThan(2);
        expect(Math.round(pages.width)).toBe(900);
        const pill = (await page.locator(".nav-pill").boundingBox())!;
        const tabs = (await page.getByTestId("tab-login").boundingBox())!;
        expect(tabs.y).toBeGreaterThan(pill.y + pill.height + 8);
        for (const part of [page.getByRole("heading", { level: 1 }), page.getByTestId("tab-signup"), page.locator(".gb-form input").first()]) {
          const box = (await part.boundingBox())!;
          expect(box.y + box.height).toBeLessThanOrEqual(height);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      }
    });
  }

  test("390x844: one page at a time: the title page, then the writing page; large text, comfortable taps", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/login/");
    await page.locator("form[data-ready]").waitFor({ state: "attached" });
    await opened(page);
    const pill = (await page.locator(".nav-pill").boundingBox())!;
    await expect(page.getByTestId("guestbook-left")).toBeVisible();
    await expect(page.getByTestId("guestbook-page")).toBeHidden();
    for (const part of [page.getByRole("heading", { level: 1 }), page.getByTestId("tab-signup"), page.getByTestId("gb-to-writing")]) {
      const box = (await part.boundingBox())!;
      expect(box.y + box.height).toBeLessThanOrEqual(pill.y);
    }
    for (const tap of [page.getByTestId("tab-signup"), page.getByTestId("gb-to-writing")]) expect((await tap.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    const stage = (await book(page).boundingBox())!;
    expect(stage.width / 390).toBeGreaterThan(0.88);
    await page.getByTestId("gb-to-writing").click();
    await expect(page.getByTestId("guestbook-page")).toBeVisible();
    await expect(page.getByTestId("guestbook-left")).toBeHidden();
    await expect(page.getByLabel("Email")).toBeFocused();
    expect(parseFloat(await page.getByLabel("Email").evaluate((el) => getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(24);
    for (const part of [page.getByLabel("Email"), page.getByLabel("Password"), page.getByTestId("login-submit"), page.getByTestId("gb-back")]) expect((await part.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.getByTestId("gb-back").click();
    await expect(page.getByTestId("guestbook-left")).toBeVisible();
    // a tab turns to the writing page in that mode
    await page.getByTestId("tab-signup").click();
    await expect(page.getByLabel("Your name")).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });

  test("390x844: at the end of the page the nav pill covers nothing", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/login/");
    await page.locator("form[data-ready]").waitFor({ state: "attached" });
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.mouse.wheel(0, -40);
    await page.waitForTimeout(500);
    const covered = await page.evaluate(() => {
      const pill = document.querySelector(".nav-pill");
      if (!pill) return [];
      const p = pill.getBoundingClientRect();
      return [...document.querySelectorAll("footer a, footer p")]
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.left < p.right && r.right > p.left && r.top < p.bottom && r.bottom > p.top;
        })
        .map((el) => el.textContent?.trim().slice(0, 30));
    });
    expect(covered).toEqual([]);
  });
});
