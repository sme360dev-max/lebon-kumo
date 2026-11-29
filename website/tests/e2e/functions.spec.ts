import { type Page, expect, test } from "@playwright/test";

const THURSDAY_1015 = new Date(2026, 10, 26, 10, 15);
const ready = (page: Page, kind: string) => page.locator(`[data-testid=${kind}-form][data-ready]`).waitFor();

test.describe("/book: Table · Function · Catering", () => {
  test("three tabs, deep-linkable with ?type=", async ({ page }) => {
    await page.goto("/book/");
    const tabs = page.getByTestId("book-tabs");
    await expect(tabs.getByRole("tab")).toHaveText(["Table", "Function", "Catering"]);
    // grouped: At Le Bon (Table · Function) and At your place (Catering)
    await expect(page.getByTestId("book-tabgroup")).toHaveCount(2);
    await expect(page.getByTestId("book-tabgroup").first()).toContainText("At Le Bon");
    await expect(page.getByTestId("book-tabgroup").first().getByRole("tab")).toHaveText(["Table", "Function"]);
    await expect(page.getByTestId("book-tabgroup").last()).toContainText("At your place");
    await expect(page.getByTestId("book-tabgroup").last().getByRole("tab")).toHaveText(["Catering"]);
    await expect(page.getByTestId("book-tab-table")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("h1")).toHaveText("Set your table.");

    await page.getByTestId("book-tab-function").click();
    await expect(page).toHaveURL(/\?type=function$/);
    await expect(page.locator("h1")).toHaveText("Host it at Le Bon.");
    await page.getByTestId("book-tab-catering").click();
    await expect(page).toHaveURL(/\?type=catering$/);
    await expect(page.locator("h1")).toHaveText("Platters, sorted.");
    await page.getByTestId("book-tab-table").click();
    await expect(page).toHaveURL(/\/book\/$/);

    for (const [type, title] of [
      ["function", "Host it at Le Bon."],
      ["catering", "Platters, sorted."],
      ["table", "Set your table."],
    ] as const) {
      await page.goto(`/book/?type=${type}`);
      await expect(page.getByTestId(`book-tab-${type}`)).toHaveAttribute("aria-selected", "true");
      await expect(page.locator("h1")).toHaveText(title);
    }
    // the menu links here
    await page.goto("/menu/");
    await expect(page.getByTestId("menu-functions")).toHaveAttribute("href", "/book/?type=function");
  });

  test("function: 9-40 guests, one painted guest per guest (one per click, the last added goes first) up to the room's places, then the caption counts; under 9 a table, over 40 a call; packages are priced from the menu", async ({ page }) => {
    await page.goto("/book/?type=function");
    await ready(page, "function");
    const scene = page.getByTestId("function-scene");
    const people = () => scene.locator("[data-person]").count();
    // a birthday by default (the cake, not a person): 16 places round the room
    const fit = (n: number) => Math.min(n, 16);
    await expect(scene.locator('[data-layer="base"] img')).toHaveCount(1);
    await expect(page.getByTestId("people-value")).toHaveText("20 guests");
    await expect(page.getByTestId("scene-caption")).toHaveText("20 guests");
    await expect.poll(people).toBe(fit(20));
    for (let i = 0; i < 11; i++) await page.getByTestId("people-minus").click();
    await expect(page.getByTestId("people-value")).toHaveText("9 guests");
    await expect(page.getByTestId("scene-caption")).toHaveText("9 guests");
    await expect.poll(people).toBe(9);
    // the near-row chairs fill first; nobody sits on the far side of the table
    await expect(scene.locator('[data-person][data-pose="seat"]')).toHaveCount(5);
    // below 9: the stepper stops and suggests a table
    await page.getByTestId("people-minus").click();
    await expect(page.getByTestId("people-value")).toHaveText("9 guests");
    await expect(page.getByTestId("suggest-table")).toContainText("Fewer than 9? Book a table");
    // every click: exactly one more (the next place), or one fewer (the last one added)
    for (let n = 10; n <= 20; n++) {
      await page.getByTestId("people-plus").click();
      await expect(page.getByTestId("scene-caption")).toHaveText(`${n} guests`);
      await expect.poll(people).toBe(fit(n));
      expect(await scene.locator("[data-person]").last().getAttribute("data-slot")).toBe(String(fit(n) - 1));
    }
    for (let n = 19; n >= 12; n--) {
      await page.getByTestId("people-minus").click();
      await expect.poll(people).toBe(fit(n));
      expect(await scene.locator("[data-person]").last().getAttribute("data-slot")).toBe(String(fit(n) - 1));
    }
    for (let i = 0; i < 8; i++) await page.getByTestId("people-plus").click();
    await expect.poll(people).toBe(16);
    // sixteen different people
    const who = await scene.locator("[data-person]").evaluateAll((els) => els.map((el) => el.getAttribute("data-who")));
    expect(new Set(who).size).toBe(16);
    for (let i = 0; i < 14; i++) await page.getByTestId("people-plus").click();
    // above 40: the stepper stops; talk to us (the venue's phone from business.json)
    for (let i = 0; i < 8; i++) await page.getByTestId("people-plus").click();
    await expect(page.getByTestId("people-value")).toHaveText("40 guests");
    await expect(page.getByTestId("suggest-call")).toContainText("Over 40? Talk to us");
    await expect(page.getByTestId("suggest-call-link")).toHaveAttribute("href", /^tel:\+61451111440$/);
    await expect(page.getByTestId("scene-caption")).toHaveText("40 guests");
    await expect.poll(people).toBe(16);
    // and a click past the limit gives the scene one small shake
    await expect(scene).toHaveAttribute("data-bump", /^[ab]$/);
    expect(await scene.locator(".pscene-stage").evaluate((el) => getComputedStyle(el).animationName)).toMatch(/ps-bump-[ab]/);
    // hosting at home instead
    await expect(page.getByTestId("suggest-catering")).toContainText("Hosting at home instead? Let us cater it");
    await expect(page.getByTestId("token-occasion").locator("option")).toHaveText(["birthday", "baby shower", "work event", "catch-up", "other"]);
    await page.getByTestId("token-package").selectOption("long-lunch");
    await expect(page.getByTestId("package-detail")).toContainText("Long Lunch");
    await expect(page.getByTestId("package-detail")).toContainText("from $41 pp");
    await expect(page.getByTestId("function-form")).toContainText("Demo pricing");
  });

  test("function: a birthday shows the cake, any other occasion a raised glass (that guest is one of the party); on submit it pulses once", async ({ page }) => {
    await page.clock.setFixedTime(THURSDAY_1015);
    await page.goto("/book/?type=function");
    await ready(page, "function");
    const scene = page.getByTestId("function-scene");
    await expect(scene.locator('[data-layer="cake"]')).toHaveAttribute("data-on", "true");
    await expect(scene.locator('[data-layer="toast"]')).not.toHaveAttribute("data-on", "true");
    await page.getByTestId("token-occasion").selectOption("work event");
    await expect(scene.locator('[data-layer="toast"]')).toHaveAttribute("data-on", "true");
    await expect(scene.locator('[data-layer="cake"]')).not.toHaveAttribute("data-on", "true");
    // the toast is given by one of the party: 16 places round the room, and the toast
    await expect.poll(() => scene.locator("[data-person]").count()).toBe(17);
    await expect(scene.locator('[data-layer="toast"]')).toHaveAttribute("data-person", "true");
    await page.getByTestId("token-date").click();
    await page.locator('[data-day="2026-11-29"]').click();
    await page.locator('[data-slot="11:00"]').click();
    await page.getByLabel("Phone").fill("0412 345 678");
    await page.getByTestId("enquiry-submit").click();
    await expect(page.getByTestId("enquiry-sent")).toBeVisible();
    const sent = page.getByTestId("function-scene");
    await expect(sent).toHaveAttribute("data-done", "true");
    expect(await sent.locator('[data-layer="toast"] img').evaluate((el) => [getComputedStyle(el).animationName, getComputedStyle(el).animationIterationCount])).toEqual(["ps-pulse", "1"]);
  });

  test("a function quote request is stored and shows in My bookings", async ({ page }) => {
    await page.clock.setFixedTime(THURSDAY_1015);
    await page.goto("/book/?type=function");
    await ready(page, "function");
    // empty submit: the first missing token takes the focus
    await page.getByTestId("enquiry-submit").click();
    await expect(page.getByTestId("token-date")).toBeFocused();
    await expect(page.getByTestId("error-date")).toBeVisible();

    await page.getByTestId("token-occasion").selectOption("baby shower");
    await page.getByTestId("token-date").click();
    await page.locator('[data-day="2026-11-29"]').click();
    await page.locator('[data-slot="11:00"]').click();
    await page.getByLabel("Phone").fill("0412 345 678");
    await page.getByLabel(/Notes/).fill("Two vegetarian, budget around $600");
    await page.getByTestId("enquiry-submit").click();

    const sent = page.getByTestId("enquiry-sent");
    await expect(sent).toContainText("Thanks — we’ll call you within 24 hours with a quote.");
    await expect(sent).toContainText("Baby shower for 20 guests, Brunch Table package");
    await expect(sent).not.toContainText(/confirmed/i);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("lebon.enquiries.v1") ?? "[]"));
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ kind: "function", people: 20, date: "2026-11-29", time: "11:00", phone: "0412 345 678", details: { occasion: "baby shower", package: "Brunch Table" } });

    // signed in, it is listed under My bookings
    await page.goto("/signup/");
    await page.locator("[data-testid=signup-form][data-ready]").waitFor();
    await page.getByLabel("Your name").fill("Rima Haddad");
    await page.getByLabel("Email").fill("rima@example.com");
    await page.getByLabel("Password").fill("demo-pass-123");
    await page.getByTestId("signup-submit").click();
    await expect(page.getByTestId("signup-welcome")).toBeVisible({ timeout: 8000 });
    await page.getByTestId("signup-continue").click();
    await expect(page).toHaveURL(/\/passport\/?$/, { timeout: 8000 });
    await page.goto("/account/#bookings");
    await expect(page.getByTestId("my-booking")).toHaveCount(1);
    await expect(page.getByTestId("my-booking")).toContainText("Function quote");
    await expect(page.getByTestId("my-booking")).toContainText("Baby shower for 20 guests");
  });

  test("catering: the guests queue behind the customer taking the boxes (one per click, 8 at most, then +N more), a platter per 10 people, the box stacks; delivery is the van, pick-up the hand-over; on submit the van drives off", async ({ page }) => {
    await page.clock.setFixedTime(THURSDAY_1015);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/book/?type=catering");
    await ready(page, "catering");
    const scene = page.getByTestId("platter-scene");
    const on = (prefix: string) => scene.locator(`[data-layer^="${prefix}"][data-on]`).count();
    await expect(scene.locator('[data-layer="base"] img')).toHaveCount(1);
    await expect(scene.locator('[data-layer="staff"]')).toHaveAttribute("data-on", "true");
    const people = () => scene.locator("[data-person]").count();
    const more = page.getByTestId("scene-more");
    // 20 people: the queue is full (8), the rest counted, two platters
    await expect.poll(people).toBe(8);
    await expect(more).toHaveText("+12 more");
    await expect(scene.locator('[data-person][data-pose="queue"]')).toHaveCount(8);
    await expect.poll(() => on("board-")).toBe(2);
    for (let n = 21; n <= 25; n++) {
      await page.getByTestId("people-plus").click();
      await expect(page.getByTestId("people-value")).toHaveText(`${n} people`);
      await expect(more).toHaveText(`+${n - 8} more`);
      await expect.poll(people).toBe(8);
    }
    await expect.poll(() => on("board-")).toBe(3);
    for (let n = 24; n >= 20; n--) {
      await page.getByTestId("people-minus").click();
      await expect(more).toHaveText(`+${n - 8} more`);
    }
    await expect.poll(() => on("board-")).toBe(2);
    await expect.poll(() => on("boxes-")).toBe(1);
    for (let i = 0; i < 10; i++) await page.getByTestId("people-plus").click();
    await expect(page.getByTestId("people-value")).toHaveText("30 people");
    await expect.poll(() => on("boxes-")).toBe(2);
    await expect.poll(() => on("board-")).toBe(3);
    for (let i = 0; i < 15; i++) await page.getByTestId("people-plus").click();
    await expect(page.getByTestId("people-value")).toHaveText("45 people");
    await expect.poll(people).toBe(8);
    await expect(more).toHaveText("+37 more");
    await expect.poll(() => on("board-")).toBe(4);
    for (let i = 0; i < 15; i++) await page.getByTestId("people-minus").click();
    for (let i = 0; i < 20; i++) await page.getByTestId("people-minus").click();
    await expect(page.getByTestId("people-value")).toHaveText("10 people");
    await expect(page.getByTestId("people-minus")).toBeDisabled(); // minimum 10
    await expect.poll(people).toBe(8);
    await expect(more).toHaveText("+2 more");
    await expect.poll(() => on("board-")).toBe(1);
    // the queue: each one a step further back (to the right), a little higher and smaller
    await expect.poll(() => scene.locator("[data-person]").last().evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
    const boxes = await scene.locator("[data-person]").evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).map((r) => ({ x: r.left, bottom: r.bottom })));
    for (let i = 1; i < boxes.length; i++) {
      expect(boxes[i].x).toBeGreaterThan(boxes[i - 1].x);
      expect(boxes[i].bottom).toBeLessThan(boxes[i - 1].bottom);
    }
    await page.getByTestId("platter-plus-sweets").click();
    await page.getByTestId("platter-plus-sweets").click();
    await expect(page.getByTestId("platter-note")).toContainText("platters chosen");
    await page.getByTestId("platter-plus-croissant").click();
    await expect(page.getByTestId("platter-qty-croissant")).toHaveText("1");
    await expect(page.getByTestId("platter-list")).toContainText("Sandwich & Bagel");
    await expect(page.getByTestId("platter-list")).toContainText("from $12.50 pp");
    // pick-up (the default): the hand-over at the counter; delivery: the van outside
    await expect(scene.locator('[data-layer="catering-handover-guest"]')).toHaveAttribute("data-on", "true");
    await expect(scene.locator('[data-layer="catering-handover-staff"]')).toHaveAttribute("data-on", "true");
    await expect(scene.locator('[data-layer="van"]')).not.toHaveAttribute("data-on", "true");
    await page.getByTestId("token-method").selectOption("delivery");
    await expect(scene.locator('[data-layer="van"]')).toHaveAttribute("data-on", "true");
    await expect(scene.locator('[data-layer="catering-handover-guest"]')).not.toHaveAttribute("data-on", "true");
    // no customer at the counter: the queue starts there, still 8
    await expect.poll(people).toBe(8);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1440);
    // submit: the van drives off to the right
    await page.getByTestId("token-date").click();
    await page.locator('[data-day="2026-11-30"]').click();
    await page.locator('[data-slot="12:00"]').click();
    await page.getByLabel("Phone").fill("0412345678");
    await page.getByTestId("enquiry-submit").click();
    await expect(page.getByTestId("enquiry-sent")).toContainText("Platters for 10 people, delivery");
    const van = page.getByTestId("platter-scene").locator('[data-layer="van"]');
    expect(await van.evaluate((el) => getComputedStyle(el).animationName)).toBe("ps-drive");
    await expect.poll(() => van.evaluate((el) => getComputedStyle(el).opacity), { timeout: 4000 }).toBe("0");
  });

});

test.describe("/book: limits, suggestions and carry-over", () => {
  test("6-8 at a table: a function is suggested once a visit (dismissible); Make it a function switches tab", async ({ page }) => {
    await page.goto("/book/");
    await ready(page, "booking");
    for (let i = 0; i < 3; i++) await page.getByTestId("guests-plus").click();
    await expect(page.getByTestId("guests-value")).toHaveText("5 guests");
    await expect(page.getByTestId("suggest-function")).toHaveCount(0);
    await page.getByTestId("guests-plus").click();
    await expect(page.getByTestId("suggest-function")).toContainText("Bigger group or a celebration? A function gets you the long table and a set menu.");
    await expect(page.getByTestId("suggest-switch")).toContainText("Make it a function");
    await page.getByTestId("suggest-close").click();
    await expect(page.getByTestId("suggest-function")).toHaveCount(0);
    await page.getByTestId("guests-plus").click();
    await expect(page.getByTestId("suggest-function")).toHaveCount(0);
    // still dismissed after a reload in the same visit
    await page.reload();
    await ready(page, "booking");
    for (let i = 0; i < 5; i++) await page.getByTestId("guests-plus").click();
    await expect(page.getByTestId("guests-value")).toHaveText("7 guests");
    await expect(page.getByTestId("suggest-function")).toHaveCount(0);
  });

  test("the 9th guest: Switch to Function carries the party (clamped to 9), the day, the time, the phone and the email; and back again", async ({ page }) => {
    await page.clock.setFixedTime(THURSDAY_1015);
    await page.goto("/book/");
    await ready(page, "booking");
    await page.getByTestId("token-date").click();
    await page.locator('[data-day="2026-11-28"]').click();
    await page.locator('[data-slot="11:00"]').click();
    await page.getByTestId("token-name").fill("Rima Haddad");
    await page.getByLabel("Phone").fill("0412 345 678");
    await page.getByLabel(/Email/).fill("rima@example.com");
    for (let i = 0; i < 7; i++) await page.getByTestId("guests-plus").click();
    await expect(page.getByTestId("guests-value")).toHaveText("8 guests");
    await page.getByTestId("suggest-switch").click();
    await expect(page).toHaveURL(/\?type=function$/);
    await ready(page, "function");
    await expect(page.getByTestId("people-value")).toHaveText("9 guests");
    await expect(page.getByTestId("token-date")).toHaveText("Sat 28 Nov");
    await expect(page.getByTestId("token-time")).toHaveText("11:00am");
    await expect(page.getByLabel("Phone")).toHaveValue("0412 345 678");
    await expect(page.getByLabel(/Email/)).toHaveValue("rima@example.com");
    // back to a table: 9 clamps to 8, the name is still there
    await page.getByTestId("book-tab-table").click();
    await ready(page, "booking");
    await expect(page.getByTestId("guests-value")).toHaveText("8 guests");
    await expect(page.getByTestId("token-name")).toHaveValue("Rima Haddad");
    await expect(page.getByTestId("token-time")).toHaveText("11:00am");
    // and on to catering: at least 10
    await page.getByTestId("book-tab-catering").click();
    await ready(page, "catering");
    await expect(page.getByTestId("people-value")).toHaveText("10 people");
    await expect(page.getByLabel("Phone")).toHaveValue("0412 345 678");
  });

  test("the painted scenes: aligned layers on one aspect-locked stage, guests fade and rise in and fade out, always gently alive", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/book/");
    await ready(page, "booking");
    const scene = page.getByTestId("table-scene");
    // the painting's own ratio; every layer within the canvas, AVIF first
    const frame = (await scene.boundingBox())!;
    expect(frame.width / frame.height).toBeCloseTo(2048 / 1365, 1);
    await expect(scene.locator('[data-layer="base"] source[type="image/avif"]')).toHaveCount(1);
    const inside = await scene.locator(".pscene-layer").evaluateAll((els) =>
      els.every((el) => {
        const s = (el as HTMLElement).style;
        return parseFloat(s.left) >= 0 && parseFloat(s.top) >= 0 && parseFloat(s.left) + parseFloat(s.width) <= 100.01 && parseFloat(s.top) + parseFloat(s.height) <= 100.01;
      }),
    );
    expect(inside).toBe(true);
    // ambient: the pendants sway, the steam drifts, the light breathes, the guests breathe, the stage drifts
    const anim = (sel: string) => scene.locator(sel).first().evaluate((el) => [getComputedStyle(el).animationName, getComputedStyle(el).animationIterationCount]);
    expect(await anim('[data-layer="pendant-1"] img')).toEqual(["ps-sway", "infinite"]);
    expect(await anim('[data-layer="steam"] img')).toEqual(["ps-steam", "infinite"]);
    expect(await anim(".pscene-light")).toEqual(["ps-light", "infinite"]);
    expect(await anim('[data-layer="guest-1"] img')).toEqual(["ps-breathe", "infinite"]);
    // the table's painted guests are its people: one per guest
    await expect.poll(() => scene.locator("[data-person]").count()).toBe(2);
    expect(await anim(".pscene-stage")).toEqual(["ps-drift", "infinite"]);
    // the guests breathe out of step
    const phases = await scene.locator(".pscene-guest img").evaluateAll((els) => new Set(els.map((el) => getComputedStyle(el).animationDelay)).size);
    expect(phases).toBeGreaterThan(2);
    // a new guest fades and rises 8px in (400ms); one removed fades out
    await page.getByTestId("guests-plus").click();
    const third = scene.locator('[data-layer="guest-3"]');
    await expect(third).toHaveAttribute("data-on", "true");
    expect(await third.evaluate((el) => getComputedStyle(el).transitionDuration)).toBe("0.4s, 0.4s");
    await expect.poll(() => third.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
    await page.getByTestId("guests-minus").click();
    await expect.poll(() => third.evaluate((el) => getComputedStyle(el).opacity)).toBe("0");
    // no rig anywhere: nothing turns at a joint
    await expect(page.locator(".cast-actor, .cast-part, [data-testid$=-cast]")).toHaveCount(0);
    // the other tabs: only the active tab's layers are on the page (the inactive tabs load nothing)
    await expect(page.locator('[data-kind="function"], [data-kind="catering"]')).toHaveCount(0);
  });

  test("reduced motion: every scene is still and nothing fades; phones: the whole painting, nothing cut at the sides", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    for (const [url, kind, id] of [["/book/", "booking", "table-scene"], ["/book/?type=function", "function", "function-scene"], ["/book/?type=catering", "catering", "platter-scene"]] as const) {
      await page.goto(url);
      await ready(page, kind);
      const scene = page.getByTestId(id);
      const names = await scene.locator(".pscene-stage, .pscene-layer img, .pscene-light").evaluateAll((els) => [...new Set(els.map((el) => getComputedStyle(el).animationName))]);
      expect(names).toEqual(["none"]);
      expect(await scene.locator("[data-person]").first().evaluate((el) => getComputedStyle(el).transitionDuration)).toBe("0s");
      const box = (await scene.boundingBox())!;
      expect(box.width / box.height).toBeCloseTo(2048 / 1365, 1);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(390);
    }
  });

  test("every tab, at its most: no person crosses the scene's frame (the queue's last may)", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const inside = (id: string) =>
      page.getByTestId(id).evaluate((frame) => {
        const f = frame.getBoundingClientRect();
        return [...frame.querySelectorAll<HTMLElement>('[data-person]:not([data-pose="queue"][data-slot="7"])')]
          .map((el) => el.getBoundingClientRect())
          .filter((r) => r.left < f.left - 0.5 || r.right > f.right + 0.5 || r.top < f.top - 0.5 || r.bottom > f.bottom + 0.5).length;
      });
    await page.goto("/book/");
    await ready(page, "booking");
    for (let i = 0; i < 6; i++) await page.getByTestId("guests-plus").click();
    await expect.poll(() => page.getByTestId("table-scene").locator("[data-person]").count()).toBe(8);
    expect(await inside("table-scene")).toBe(0);
    // past 8: one small shake, and the suggestion
    await page.getByTestId("guests-plus").click();
    await expect(page.getByTestId("table-scene")).toHaveAttribute("data-bump", /^[ab]$/);
    await expect(page.getByTestId("suggest-function")).toBeVisible();
    await page.goto("/book/?type=function");
    await ready(page, "function");
    for (let i = 0; i < 20; i++) await page.getByTestId("people-plus").click();
    await expect.poll(() => page.getByTestId("function-scene").locator("[data-person]").count()).toBe(16);
    expect(await inside("function-scene")).toBe(0);
    await page.goto("/book/?type=catering");
    await ready(page, "catering");
    for (let i = 0; i < 20; i++) await page.getByTestId("people-plus").click();
    await expect.poll(() => page.getByTestId("platter-scene").locator("[data-person]").count()).toBe(8);
    expect(await inside("platter-scene")).toBe(0);
  });

  for (const width of [360, 390, 768, 820, 1024, 1280, 1440, 1920]) {
    test(`${width}: no sideways scroll on /book, on any tab`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      for (const url of ["/book/", "/book/?type=function", "/book/?type=catering"]) {
        await page.goto(url);
        await page.waitForLoadState("networkidle");
        expect(await page.evaluate(() => document.documentElement.scrollWidth), url).toBeLessThanOrEqual(width);
      }
    });
  }

});
