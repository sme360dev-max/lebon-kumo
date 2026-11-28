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

test.describe("/login: the Passport Atelier", () => {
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
  const booklet = (page: Page) => page.getByTestId("login-booklet");
  /** the seal a name gives (its signature: rings-style-turn-monogram) */
  const sealOf = (page: Page, scope: string) => page.locator(`${scope} .seal`).first().getAttribute("data-seal");

  test("on load: the booklet shut in the centre, the generic seal pressed blind, nothing personal; no stamp, no MRZ, no board, no box", async ({ page }) => {
    await page.goto("/login/");
    await page.locator("[data-testid=login-form][data-ready]").waitFor();
    await expect(page.locator("[data-testid^=checkin-board], .cboard, .lticket, [data-testid=entry-stamp], [data-testid=login-mrz], .pstamp, .lp-mrz")).toHaveCount(0);
    await expect(booklet(page)).toHaveAttribute("data-pose", "closed");
    await expect(booklet(page)).toHaveAttribute("data-seal", "generic");
    // the generic seal: fixed variables, no monogram, Le Bon's mark in its centre; no colour (a dark relief)
    expect(await sealOf(page, ".cseal-generic")).toBe("3-leaf-0-");
    await expect(page.locator(".cseal-generic .cseal-mark")).toBeVisible();
    await expect(page.getByTestId("login-cover-foil")).toHaveCount(0);
    await expect(page.locator(".cseal .seal-mono")).toHaveCount(0);
    // round 10's materials are kept
    for (const part of ["login-stitch", "login-ribbon", "login-pages"]) await expect(page.getByTestId(part)).toBeVisible();
    await expect(booklet(page).locator(".pcover-title")).toHaveText("Le Bon");
    // no box, the page is the field
    const stage = await page.getByTestId("login-stage").evaluate((el) => {
      const cs = getComputedStyle(el);
      return { bg: cs.backgroundColor, image: cs.backgroundImage, radius: cs.borderTopLeftRadius, border: cs.borderTopWidth, shadow: cs.boxShadow };
    });
    expect(stage).toEqual({ bg: "rgba(0, 0, 0, 0)", image: "none", radius: "0px", border: "0px", shadow: "none" });
    expect(await page.locator("main").evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(169, 204, 227)");
    await expect(page.getByTestId("login-brand")).toHaveText("LEBON");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Welcome back.");
  });

  test("typing: the cover lifts a little with the email's length; the email is never drawn; password dots only nudge", async ({ page }) => {
    await page.goto("/login/");
    await page.locator("[data-testid=login-form][data-ready]").waitFor();
    const lift = () => booklet(page).evaluate((el) => Number(getComputedStyle(el).getPropertyValue("--lift")));
    expect(await lift()).toBe(0);
    await page.getByLabel("Email").pressSequentially("nadia");
    const five = await lift();
    expect(five).toBeGreaterThan(0.2);
    await page.getByLabel("Email").pressSequentially(".karam@example.com");
    expect(await lift()).toBeGreaterThan(five);
    await expect(booklet(page)).toHaveAttribute("data-pose", "peek");
    const text = (await page.getByTestId("login-stage").textContent()) ?? "";
    expect(text.toLowerCase()).not.toContain("nadia");
    expect(text).not.toContain("@");
    expect(await page.getByTestId("login-stage").innerHTML()).not.toContain("example.com");
    await page.getByLabel("Password").pressSequentially("ab");
    await expect(booklet(page)).toHaveAttribute("data-nudge", "b");
    // still generic
    await expect(booklet(page)).toHaveAttribute("data-seal", "generic");
  });

  test("a wrong password: one small shake, the seal stays generic, the inline error, the fields keep their values", async ({ page }) => {
    await account(page, "wrong@example.com");
    await page.getByLabel("Email").fill("wrong@example.com");
    await page.getByLabel("Password").fill("not-the-password");
    await page.getByTestId("login-submit").click();
    const error = page.getByTestId("error-form");
    await expect(error).toContainText("don't match");
    await expect(booklet(page)).toHaveAttribute("data-shake", "a");
    expect(await page.locator(".apass-tilt").evaluate((el) => getComputedStyle(el).animationName)).toBe("apass-shake-a");
    await expect(booklet(page)).toHaveAttribute("data-seal", "generic");
    await expect(page.getByTestId("login-cover-foil")).toHaveCount(0);
    await expect(page.getByLabel("Email")).toHaveValue("wrong@example.com");
    await expect(page.getByLabel("Password")).toHaveValue("not-the-password");
    const [r, , b] = (await error.evaluate((el) => getComputedStyle(el).color)).match(/\d+/g)!.map(Number);
    expect(b).toBeGreaterThan(r); // the navy text colour, not red
    await expect(page).toHaveURL(/\/login\/?$/);
  });

  test("sign in: the member's own seal draws in, gold foil flows in, the cover opens toward the viewer, then /passport", async ({ page }) => {
    await account(page, "nadia@example.com");
    await page.getByLabel("Email").fill("nadia@example.com");
    await page.getByLabel("Password").fill("demo-pass-123");
    const started = Date.now();
    await page.keyboard.press("Enter");
    // their seal: the same one the name always gives (and not the generic one)
    await expect(booklet(page)).toHaveAttribute("data-seal", /morph|foil/);
    const theirs = await sealOf(page, ".cseal-member");
    expect(theirs).toMatch(/^[234]-(khatam|leaf|lattice)-(0|11\.25|22\.5)-NK$/);
    expect(await sealOf(page, ".cseal-gold")).toBe(theirs);
    await expect(booklet(page)).toHaveAttribute("data-seal", "foil");
    await expect(page.locator(".cseal-gold .seal-mono")).toHaveText("NK");
    // the foil: flowing in from the centre (a mask), gold
    expect(await page.getByTestId("login-cover-foil").evaluate((el) => getComputedStyle(el).color)).toBe("rgb(214, 184, 105)");
    await expect(booklet(page)).toHaveAttribute("data-pose", "hello");
    await expect(page.getByTestId("login-status")).toHaveText("Signed in. Welcome back, Nadia.");
    // no stamp, no MRZ, no email on the booklet
    await expect(page.locator("[data-testid=entry-stamp], .pstamp, .lp-mrz")).toHaveCount(0);
    expect(await page.getByTestId("login-stage").textContent()).not.toContain("@");
    await expect(page).toHaveURL(/\/passport\/?$/, { timeout: 5000 });
    expect(Date.now() - started).toBeLessThan(2900); // 1.8s, plus the navigation
  });

  test("a tap anywhere skips to the redirect; a same-site ?next= is honoured", async ({ page }) => {
    await account(page, "skip@example.com");
    await page.goto("/login/?next=/account/");
    await page.locator("[data-testid=login-form][data-ready]").waitFor();
    await page.getByLabel("Email").fill("skip@example.com");
    await page.getByLabel("Password").fill("demo-pass-123");
    const started = Date.now();
    await page.keyboard.press("Enter");
    await expect(booklet(page)).toHaveAttribute("data-seal", /morph|foil/);
    await page.mouse.click(40, 500);
    await expect(page).toHaveURL(/\/account\/?$/, { timeout: 4000 });
    expect(Date.now() - started).toBeLessThan(1700);
  });

  test("create account: the page slides forward, the name is letterpressed, the seal draws itself; Press to emboss by click; /passport shows 1 of 8", async ({ page }) => {
    await page.goto("/login/");
    await page.locator("[data-testid=login-form][data-ready]").waitFor();
    // switching tabs opens the booklet (and back again)
    await page.getByTestId("tab-signup").click();
    await expect(page).toHaveURL(/\/signup\/?$/);
    await expect(booklet(page)).toHaveAttribute("data-pose", "open");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Create your passport.");
    expect(await page.locator(".apass-idpage").evaluate((el) => getComputedStyle(el).transitionDuration)).toBe("0.5s");
    await expect.poll(() => page.locator(".apass-idpage").evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m43)).toBeGreaterThan(30);
    await page.getByTestId("tab-login").click();
    await expect(booklet(page)).toHaveAttribute("data-pose", "closed");
    await page.getByTestId("tab-signup").click();
    // the identity page: labels, an empty dotted circle, no MRZ
    await expect(page.locator(".lp-fields dt")).toHaveText(["Name", "Member no.", "Member since"]);
    await expect(page.getByTestId("login-identity").locator(".ppage-foot")).toHaveText("Dernancourt, SA");
    await expect(page.getByTestId("login-page-seal")).toHaveAttribute("data-empty", "true");
    await expect(page.getByTestId("login-holder")).toHaveText("");
    // the name is pressed in letter by letter (no cursor); the seal draws itself a moment later
    await page.getByLabel("Your name").pressSequentially("Rima Haddad");
    await expect(page.getByTestId("login-holder")).toHaveText(/^RIMA\sHADDAD$/);
    await expect(page.getByTestId("login-holder").locator(".lp-char")).toHaveCount(11);
    expect(await page.getByTestId("login-holder").locator(".lp-char").first().evaluate((el) => getComputedStyle(el).animationDuration)).toBe("0.12s");
    await expect(page.getByTestId("login-page-seal").locator(".seal")).toHaveAttribute("data-seal", /-RH$/);
    const pageSeal = await sealOf(page, "[data-testid=login-page-seal]");
    expect(await page.getByTestId("login-page-seal").locator(".seal-line").first().evaluate((el) => getComputedStyle(el).animationName)).toBe("seal-draw");
    await expect(page.getByTestId("login-number")).toHaveText(/^LB-\d{4}-\d{4}$/);
    // the email and the password leave the page alone
    await page.getByLabel("Email").fill("rima.new@example.com");
    await page.getByLabel("Password").fill("demo-pass-123");
    expect(await sealOf(page, "[data-testid=login-page-seal]")).toBe(pageSeal);
    expect(await page.getByTestId("login-stage").textContent()).not.toContain("@");
    // Press to emboss, by click
    const press = page.getByTestId("signup-submit");
    await expect(press).toHaveText("Press to emboss");
    expect(await press.evaluate((el) => [getComputedStyle(el).userSelect, getComputedStyle(el).touchAction])).toEqual(["none", "manipulation"]);
    await press.click();
    // the seal is foiled onto the cover (the same seal as on the page); no stamp is shown
    await expect(booklet(page)).toHaveAttribute("data-seal", "foil", { timeout: 4000 });
    expect(await sealOf(page, ".cseal-gold")).toBe(pageSeal);
    await expect(page.locator("[data-testid=entry-stamp], .pstamp")).toHaveCount(0);
    await expect(booklet(page)).toHaveAttribute("data-pose", "won", { timeout: 4000 });
    await expect(page.getByTestId("login-caption")).toHaveText("Your story begins here.");
    await expect(page.getByTestId("signup-welcome")).toBeVisible({ timeout: 4000 });
    // the first stamp is in the store, so the passport agrees; the avatar is their seal
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("lebon.passport.v1") ?? "{}").stamps)).toBe(1);
    await expect(page.getByTestId("account-button").locator(".seal")).toHaveAttribute("data-seal", pageSeal!);
    await page.getByTestId("signup-continue").click();
    await expect(page).toHaveURL(/\/passport\/?$/);
    await expect(page.getByTestId("passport-status")).toHaveText("7 stamps to go.");
  });

  test("Press to emboss works from the keyboard, and by press-and-hold; letting go early springs back and sends nothing", async ({ page }) => {
    await page.goto("/signup/");
    await page.locator("[data-testid=signup-form][data-ready]").waitFor();
    await page.getByLabel("Your name").fill("Hold Tester");
    await page.getByLabel("Email").fill("hold@example.com");
    await page.getByLabel("Password").fill("demo-pass-123");
    const press = page.getByTestId("signup-submit");
    await press.scrollIntoViewIfNeeded();
    const box = (await press.boundingBox())!;
    // an early release: the booklet starts down, springs back, and no account is made
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await expect(booklet(page)).toHaveAttribute("data-hold", "true");
    await page.waitForTimeout(250);
    await page.mouse.up();
    await expect(booklet(page)).not.toHaveAttribute("data-hold", "true");
    await page.waitForTimeout(500);
    await expect(booklet(page)).toHaveAttribute("data-pose", "open");
    expect(await page.evaluate(() => localStorage.getItem("lebon.session.v1"))).toBeNull();
    // held to the end: it embosses
    await page.mouse.down();
    await expect(booklet(page)).toHaveAttribute("data-seal", "foil", { timeout: 5000 });
    await page.mouse.up();
    await expect(page.getByTestId("signup-welcome")).toBeVisible({ timeout: 5000 });
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("lebon.session.v1") ?? "{}").name)).toBe("Hold Tester");

    // the keyboard: Enter in a field
    await page.evaluate(() => localStorage.clear());
    await page.goto("/signup/");
    await page.locator("[data-testid=signup-form][data-ready]").waitFor();
    await page.getByLabel("Your name").fill("Key Tester");
    await page.getByLabel("Email").fill("key@example.com");
    await page.getByLabel("Password").fill("demo-pass-123");
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("signup-welcome")).toBeVisible({ timeout: 5000 });
  });

  test("the seal travels: the wallet pass preview shows it", async ({ page }) => {
    await account(page, "wallet@example.com", "Rima Haddad");
    await page.getByLabel("Email").fill("wallet@example.com");
    await page.getByLabel("Password").fill("demo-pass-123");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/passport\/?$/, { timeout: 5000 });
    await page.goto("/login/");
    await page.locator("[data-testid=account-panel]").waitFor();
    // signed in: their seal is on the cover, simply there
    await expect(booklet(page)).toHaveAttribute("data-seal", "foil");
    await page.locator(".wallet-badge").first().click();
    await expect(page.getByTestId("wallet-pass").locator(".wpass-seal .seal")).toHaveAttribute("data-seal", /-RH$/);
  });

  test("reduced motion: no lifts, slides or morphs; the final states appear, then /passport", async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: "reduce" });
    const page = await context.newPage();
    await account(page, "calm@example.com");
    expect(await page.evaluate(() => document.documentElement.hasAttribute("data-pass-enter"))).toBe(false);
    expect(await page.locator(".apass-cover").evaluate((el) => getComputedStyle(el).transitionDuration)).toBe("0s");
    await page.getByTestId("tab-signup").click();
    expect(await page.locator(".apass-idpage").evaluate((el) => getComputedStyle(el).transitionDuration)).toBe("0s");
    await page.getByLabel("Your name").fill("Calm Person");
    await expect(page.getByTestId("login-page-seal").locator(".seal")).toHaveAttribute("data-seal", /-CP$/);
    expect(await page.getByTestId("login-page-seal").locator(".seal-line").first().evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
    await page.getByTestId("tab-login").click();
    await page.getByLabel("Email").fill("calm@example.com");
    await page.getByLabel("Password").fill("demo-pass-123");
    await page.keyboard.press("Enter");
    await expect(booklet(page)).toHaveAttribute("data-seal", "foil");
    expect(await page.getByTestId("login-cover-foil").evaluate((el) => getComputedStyle(el).transitionDuration)).toBe("0s");
    await expect(page).toHaveURL(/\/passport\/?$/, { timeout: 5000 });
    await context.close();
  });

  test("the entrance plays once per visit", async ({ page }) => {
    await page.goto("/login/");
    expect(await page.evaluate(() => sessionStorage.getItem("lebon.pass.entered"))).toBe("1");
    await expect.poll(() => page.evaluate(() => document.documentElement.hasAttribute("data-pass-enter"))).toBe(false);
    await page.reload();
    await page.locator("[data-testid=login-form][data-ready]").waitFor();
    expect(await page.evaluate(() => document.documentElement.hasAttribute("data-pass-enter"))).toBe(false);
  });

  for (const [width, height] of [
    [1440, 900],
    [1366, 768],
  ]) {
    test(`${width}x${height}: a centre stage (no split): the booklet, the heading, the tabs and the first field above the fold`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      for (const route of ["/login/", "/signup/"]) {
        await page.goto(route);
        await page.locator("form[data-ready]").waitFor();
        await page.waitForTimeout(1100);
        const book = (await page.locator(".apass-pages").boundingBox())!;
        const form = (await page.locator(".login-form").boundingBox())!;
        // centred, one above the other
        expect(Math.abs(form.x + form.width / 2 - width / 2)).toBeLessThan(2);
        expect(Math.round(form.width)).toBe(440);
        expect(book.y + book.height).toBeLessThan(form.y + 8);
        if (route === "/login/") expect(Math.abs(book.x + book.width / 2 - width / 2)).toBeLessThan(14);
        expect(book.y).toBeGreaterThan(70);
        const heading = page.getByRole("heading", { level: 1 });
        expect(parseFloat(await heading.evaluate((el) => getComputedStyle(el).fontSize))).toBe(48);
        const first = page.locator(".login-fields input").first();
        for (const part of [heading, page.getByTestId("tab-signup"), first]) {
          const box = (await part.boundingBox())!;
          expect(box.y + box.height).toBeLessThanOrEqual(height);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      }
    });
  }

  test("390x844: the booklet (under 260px tall) above the heading, the tabs and the first field, all on the first screen; no box", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const route of ["/login/", "/signup/"]) {
      await page.goto(route);
      await page.locator("form[data-ready]").waitFor();
      await page.waitForTimeout(1100);
      const pill = (await page.locator(".nav-pill").boundingBox())!;
      const book = (await page.locator(".apass-pages").boundingBox())!;
      expect(book.height).toBeLessThanOrEqual(260);
      expect(book.x).toBeGreaterThanOrEqual(0);
      expect(book.x + book.width).toBeLessThanOrEqual(390);
      const heading = page.getByRole("heading", { level: 1 });
      expect((await heading.boundingBox())!.y).toBeGreaterThan(book.y + book.height);
      for (const part of [heading, page.getByTestId("tab-signup"), page.locator(".login-fields input").first()]) {
        const box = (await part.boundingBox())!;
        expect(box.y + box.height).toBeLessThanOrEqual(pill.y);
      }
      // the open identity page stays inside the screen
      const id = (await page.getByTestId("login-identity").boundingBox())!;
      if (route === "/signup/") expect(id.x + id.width).toBeLessThanOrEqual(392);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    }
  });

  test("390x844: at the end of the page the nav pill covers nothing", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/login/");
    await page.locator("form[data-ready]").waitFor();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.mouse.wheel(0, -40);
    await page.waitForTimeout(500);
    const covered = await page.evaluate(() => {
      const pill = document.querySelector(".nav-pill");
      if (!pill) return [];
      const p = pill.getBoundingClientRect();
      return [...document.querySelectorAll("form button, form p, form label, footer a, footer p")]
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.left < p.right && r.right > p.left && r.top < p.bottom && r.bottom > p.top;
        })
        .map((el) => el.textContent?.trim().slice(0, 30));
    });
    expect(covered).toEqual([]);
  });
});
