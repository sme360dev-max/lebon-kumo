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

  test("function: 9-40 guests at a party (about 60% seated, 40% standing, never more than 14 drawn); under 9 a table, over 40 a call; packages are priced from the menu", async ({ page }) => {
    await page.goto("/book/?type=function");
    await ready(page, "function");
    const scene = page.getByTestId("function-scene");
    await expect(scene.locator("picture, img")).toHaveCount(0);
    await expect(page.getByTestId("people-value")).toHaveText("20 guests");
    await expect(page.getByTestId("scene-caption")).toHaveText("20 guests");
    // 20 guests: 12 figures, 7 at the table and 5 standing around it
    await expect(scene).toHaveAttribute("data-drawn", "12");
    await expect.poll(() => scene.locator(".bs-guest").count()).toBe(7);
    await expect(scene.locator(".bs-stander")).toHaveCount(5);
    await expect(scene).not.toHaveAttribute("data-zoomed", "true");
    // the party's own things: the garland behind, a clothed table, the gifts
    for (const id of ["ctx-party", "prop-long-table-cloth", "prop-gift-pile"]) await expect(scene.locator(`use[href$="#${id}"]`)).toHaveCount(1);
    for (let i = 0; i < 11; i++) await page.getByTestId("people-minus").click();
    await expect(page.getByTestId("people-value")).toHaveText("9 guests");
    await expect(page.getByTestId("scene-caption")).toHaveText("9 guests");
    await expect(scene).toHaveAttribute("data-drawn", "7");
    // below 9: the stepper stops and suggests a table
    await page.getByTestId("people-minus").click();
    await expect(page.getByTestId("people-value")).toHaveText("9 guests");
    await expect(page.getByTestId("suggest-table")).toContainText("Fewer than 9? Book a table");
    // above 40: the stepper stops; talk to us (the venue's phone from business.json)
    for (let i = 0; i < 32; i++) await page.getByTestId("people-plus").click();
    await expect(page.getByTestId("people-value")).toHaveText("40 guests");
    await expect(page.getByTestId("suggest-call")).toContainText("Over 40? Talk to us");
    await expect(page.getByTestId("suggest-call-link")).toHaveAttribute("href", /^tel:\+61451111440$/);
    // a big crowd: still 14 figures at most; the camera eases out and the back row thins to half ink
    await expect(scene).toHaveAttribute("data-drawn", "14");
    await expect(scene).toHaveAttribute("data-zoomed", "true");
    await expect.poll(() => scene.locator(".bs-guest").count(), { timeout: 8000 }).toBe(8);
    await expect(scene.locator(".bs-stander")).toHaveCount(6);
    await expect(scene.locator('.bs-back[data-thin]')).toHaveCSS("opacity", "0.5");
    // hosting at home instead
    await expect(page.getByTestId("suggest-catering")).toContainText("Hosting at home instead? Let us cater it");
    await expect(page.getByTestId("token-occasion").locator("option")).toHaveText(["birthday", "baby shower", "work event", "catch-up", "other"]);
    await page.getByTestId("token-package").selectOption("long-lunch");
    await expect(page.getByTestId("package-detail")).toContainText("Long Lunch");
    await expect(page.getByTestId("package-detail")).toContainText("from $41 pp");
    await expect(page.getByTestId("function-form")).toContainText("Demo pricing");
  });

  test("function: the occasion drives one moment: a birthday cake is carried in and the standing guests clap; a work event gets a toast", async ({ page }) => {
    await page.goto("/book/?type=function");
    await ready(page, "function");
    const scene = page.getByTestId("function-scene");
    // a birthday (the default): the cake walks in, is set down, the standing guests clap
    await expect(page.getByTestId("scene-cake-walk")).toHaveCount(1, { timeout: 9000 });
    await expect(scene.locator('use[href$="#prop-cake-candles"]')).toHaveCount(1, { timeout: 4000 });
    const clapping = await scene.locator(".bs-stander use").evaluateAll((uses) => uses.map((u) => u.getAttribute("href") ?? ""));
    expect(clapping.length).toBeGreaterThan(0);
    for (const pose of clapping) expect(pose).toMatch(/-clap$/);
    // and it passes: the cake is gone again within the loop
    await expect(scene.locator('use[href$="#prop-cake-candles"]')).toHaveCount(0, { timeout: 7000 });
    // a work event: no cake; someone gives a toast and the glasses go up
    await page.getByTestId("token-occasion").selectOption("work event");
    await expect(scene.locator('use[href$="#P1-toast-speech"]')).toHaveCount(1, { timeout: 9000 });
    await expect(scene.locator('use[href$="#prop-cake-candles"], [data-testid=scene-cake-walk]')).toHaveCount(0);
    const raised = await scene.locator(".bs-guest .bs-sit").evaluateAll((uses) => uses.map((u) => u.getAttribute("href") ?? ""));
    for (const pose of raised) expect(pose).toMatch(/raise-glass$/);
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

  test("catering: three panels the scene pans across (kitchen, on the way, your place); boards follow the platters; pick-up vs delivery", async ({ page }) => {
    await page.clock.setFixedTime(THURSDAY_1015);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/book/?type=catering");
    await ready(page, "catering");
    const scene = page.getByTestId("platter-scene");
    const pan = page.getByTestId("scene-pan");
    const panel = (n: number) => scene.locator(`.bs-panel[data-panel="${n}"]`);
    const boards = (n: number) => panel(n).locator('use[href$="#prop-board-full-spot"]');
    await expect(scene.locator("picture, img")).toHaveCount(0);
    // 1. the kitchen: one board per platter on the order (1-4), the boxes stack with the head count
    await expect(pan).toHaveAttribute("data-panel", "0");
    await expect(panel(0).locator('use[href$="#ctx-kitchen"]')).toHaveCount(1);
    await expect(panel(0).locator('use[href$="#S1-carry-platter"]')).toHaveCount(1);
    await expect(boards(0)).toHaveCount(2);
    await page.getByTestId("platter-plus-sweets").click();
    await page.getByTestId("platter-plus-sweets").click();
    await expect(page.getByTestId("platter-note")).toContainText("4 platters chosen");
    await expect(boards(0)).toHaveCount(4);
    await page.getByTestId("platter-plus-sweets").click();
    await expect(boards(0)).toHaveCount(4); // never more than four drawn
    for (let i = 0; i < 3; i++) await page.getByTestId("platter-minus-sweets").click();
    await expect(boards(0)).toHaveCount(2);
    await expect(panel(0).locator('use[href$="#prop-kraft-boxes"]')).toHaveCount(1);
    for (let i = 0; i < 10; i++) await page.getByTestId("people-plus").click();
    await expect(page.getByTestId("people-value")).toHaveText("30 people");
    await expect(panel(0).locator('use[href$="#prop-kraft-boxes"]')).toHaveCount(2);
    for (let i = 0; i < 20; i++) await page.getByTestId("people-minus").click();
    await expect(page.getByTestId("people-value")).toHaveText("10 people");
    await expect(page.getByTestId("people-minus")).toBeDisabled(); // minimum 10
    await page.getByTestId("platter-plus-croissant").click();
    await expect(page.getByTestId("platter-qty-croissant")).toHaveText("1");
    await expect(page.getByTestId("platter-list")).toContainText("Sandwich & Bagel");
    await expect(page.getByTestId("platter-list")).toContainText("from $12.50 pp");

    // 2. on the way: delivery is the van (the driver in the window, Le Bon's mark on its side) on a moving street
    await page.getByTestId("token-method").selectOption("delivery");
    await expect(pan).toHaveAttribute("data-panel", "1");
    await expect(page.getByTestId("scene-van")).toHaveCount(1);
    await expect(panel(1).locator('use[href$="#S1-drive"]')).toHaveCount(1);
    await expect(panel(1).locator('use[href$="#ctx-street"]')).toHaveCount(2);
    expect(await panel(1).locator(".bs-street").evaluate((el) => getComputedStyle(el).animationName)).toBe("bs-street");
    // the camera pans (a transform on the scene's own group); the page does not scroll sideways
    await expect.poll(() => pan.evaluate((el) => Math.round(new DOMMatrix(getComputedStyle(el).transform).m41))).toBe(-2400);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1440);
    // pick-up: a hand-over at the counter instead
    await page.getByTestId("token-method").selectOption("pick-up");
    await expect(page.getByTestId("scene-van")).toHaveCount(0);
    await expect(panel(1).locator('use[href$="#S1-hand-over-box"]')).toHaveCount(1);
    await expect(panel(1).locator('use[href$="#P2-reach-food"]')).toHaveCount(1);
    await page.getByTestId("token-method").selectOption("delivery");

    // 3. your place: plays when the day and the time are set, and again on submit
    await page.getByTestId("token-date").click();
    await page.locator('[data-day="2026-11-30"]').click();
    await page.locator('[data-slot="12:00"]').click();
    await expect(pan).toHaveAttribute("data-panel", "2");
    for (const id of ["ctx-garden", "prop-house-front", "prop-garden-table"]) await expect(panel(2).locator(`use[href$="#${id}"]`)).toHaveCount(1);
    expect(await panel(2).locator(".bs-stander").count()).toBeGreaterThanOrEqual(3);
    await page.getByLabel("Phone").fill("0412345678");
    await page.getByTestId("enquiry-submit").click();
    await expect(page.getByTestId("enquiry-sent")).toContainText("Platters for 10 people, delivery");
    await expect(page.getByTestId("scene-pan")).toHaveAttribute("data-panel", "2");
    await expect(page.locator('.bs-panel[data-panel="2"] [data-testid=tent-title]')).toHaveText("QUOTE REQUESTED");
    await expect(page.locator('.bs-panel[data-panel="2"] .bs-card')).toHaveAttribute("data-flipped", "true");
    // the card's words stay on the card once it has turned
    await page.waitForTimeout(800);
    const off = await page.locator('.bs-panel[data-panel="2"] .bs-card').evaluate((card) => {
      // where the card's face is on screen (the drawing's point 510, 612), against where the words are
      const use = card.querySelector("use") as SVGGraphicsElement;
      const face = new DOMPoint(510, 612).matrixTransform(use.getScreenCTM()!);
      const words = (card.querySelector(".bs-card-text") as SVGGraphicsElement).getBoundingClientRect();
      const tile = use.getScreenCTM()!.a; // screen pixels per drawing unit
      return { dx: (words.left + words.width / 2 - face.x) / tile, dy: (words.top + words.height / 2 - face.y) / tile };
    });
    expect(Math.abs(off.dx)).toBeLessThan(12);
    expect(Math.abs(off.dy)).toBeLessThan(12);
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

  test("the scenes: ink on ivory paper; guests arrive seated in pairs (back row from 5), three people in turn, each with a blue cup or a plate; a sent function raises every glass", async ({ page }) => {
    await page.clock.setFixedTime(THURSDAY_1015);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/book/");
    await ready(page, "booking");
    const scene = page.getByTestId("table-scene");
    // printed on good paper: warm ivory, a hairline navy border at 15%, a soft inner shadow; no light-blue panel
    const paper = await scene.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { color: cs.backgroundColor, border: cs.borderTopColor, shadow: cs.boxShadow, sil: cs.getPropertyValue("--sil").trim() };
    });
    expect(paper.color).toBe("rgb(247, 243, 234)");
    expect(paper.border).toBe("rgba(20, 39, 58, 0.15)");
    expect(paper.shadow).toContain("inset");
    expect(paper.sil).toBe("#f7f3ea");
    // the café behind: the window, and two pendants that sway
    await expect(scene.locator('use[href$="#ctx-cafe"]')).toHaveCount(1);
    await expect(scene.locator(".bs-pendant")).toHaveCount(2);
    expect(await scene.locator(".bs-pendant").first().evaluate((el) => getComputedStyle(el).animationName)).toBe("bs-sway");
    // depth: the layers follow the pointer (the context lines twice as far as the people)
    const box = (await scene.boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.9, box.y + box.height * 0.5);
    await expect.poll(() => scene.evaluate((el) => Number((el as HTMLElement).style.getPropertyValue("--px")))).toBeGreaterThan(0.5);
    const shift = (sel: string) => scene.locator(sel).first().evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m41);
    await expect.poll(async () => Math.abs((await shift(".bs-depth-back")) / ((await shift(".bs-depth-mid")) || 1))).toBeCloseTo(2, 0);
    await page.mouse.move(5, 5);

    await page.getByTestId("guests-plus").click();
    // a new guest walks in
    await expect(scene.locator('.bs-guest[data-state="arrive"]')).toHaveCount(1);
    await expect.poll(() => scene.locator(".bs-guest").count()).toBe(3);
    await expect.poll(() => scene.locator('.bs-guest[data-state="arrive"]').count(), { timeout: 4000 }).toBe(0);
    await expect(scene.locator(".bs-prop")).toHaveCount(3);
    const props = await scene.locator(".bs-prop use").evaluateAll((uses) => uses.map((u) => (u.getAttribute("href") ?? "").split("#")[1]));
    for (const prop of props) expect(["prop-cup-blue", "prop-plate-food"]).toContain(prop);
    for (let i = 0; i < 3; i++) await page.getByTestId("guests-plus").click();
    await expect.poll(() => scene.locator('[data-row="1"] .bs-guest').count()).toBe(2);
    // neighbours differ: P1, P2 and P3 in turn
    const people = await scene.locator(".bs-guest .bs-sit").evaluateAll((uses) => uses.map((u) => (u.getAttribute("href") ?? "").match(/#(P\d)/)?.[1]));
    expect(people.slice().sort().slice(0, 1)).toEqual(["P1"]);
    expect(new Set(people)).toEqual(new Set(["P1", "P2", "P3"]));
    // one leaves
    await page.getByTestId("guests-minus").click();
    await expect(scene.locator('.bs-guest[data-state="leave"]')).toHaveCount(1);
    await expect.poll(() => scene.locator(".bs-guest").count(), { timeout: 3000 }).toBe(5);

    // a sent function: everyone raises a glass, seated and standing, and the card turns
    await page.goto("/book/?type=function");
    await ready(page, "function");
    await page.getByTestId("token-date").click();
    await page.locator('[data-day="2026-11-29"]').click();
    await page.locator('[data-slot="11:00"]').click();
    await page.getByLabel("Phone").fill("0412 345 678");
    await page.getByTestId("enquiry-submit").click();
    await expect(page.getByTestId("enquiry-sent")).toBeVisible();
    const fn = page.getByTestId("function-scene");
    await expect(page.getByTestId("tent-title")).toHaveText("QUOTE REQUESTED");
    const seated = await fn.locator(".bs-guest .bs-sit").evaluateAll((uses) => uses.map((u) => u.getAttribute("href") ?? ""));
    expect(seated.length).toBe(7);
    for (const pose of seated) expect(pose).toMatch(/raise-glass$/);
    const standing = await fn.locator(".bs-stander use").evaluateAll((uses) => uses.map((u) => u.getAttribute("href") ?? ""));
    expect(standing.length).toBe(5);
    for (const pose of standing) expect(pose).toMatch(/stand-glass$/);
  });

  test("a tab switch cross-fades the scene with a 3% scale ease; no figure floats or sinks (feet on the floor line)", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/book/");
    await ready(page, "booking");
    await page.getByTestId("book-tab-function").click();
    const svg = page.getByTestId("function-scene").locator("svg");
    expect(await svg.evaluate((el) => [getComputedStyle(el).animationName, getComputedStyle(el).animationDuration])).toEqual(["bs-cam", "0.5s"]);
    await page.waitForTimeout(900);
    // every standing figure's feet are on the same line as the table's legs (the floor)
    const feet = await page.getByTestId("function-scene").evaluate((el) => {
      const bottoms = (sel: string) => [...el.querySelectorAll(sel)].map((n) => Math.round((n as SVGGraphicsElement).getBoundingClientRect().bottom));
      return { standers: bottoms(".bs-stander"), table: bottoms('use[href$="#prop-long-table-cloth"]')[0] };
    });
    expect(feet.standers.length).toBeGreaterThan(0);
    for (const y of feet.standers) expect(Math.abs(y - feet.table)).toBeLessThanOrEqual(3);
    // everyone and everything is inside the paper, at 24 guests too (the right-hand group, the gifts)
    for (let i = 0; i < 4; i++) await page.getByTestId("people-plus").click();
    await expect(page.getByTestId("function-scene")).toHaveAttribute("data-drawn", "13");
    await page.waitForTimeout(1200);
    const outside = await page.getByTestId("function-scene").evaluate((el) => {
      const frame = el.getBoundingClientRect();
      return [...el.querySelectorAll('.bs-stander use, .bs-guest .bs-sit, use[href$="#prop-gift-pile"]')]
        .map((n) => (n as SVGGraphicsElement).getBBox && (n as SVGGraphicsElement).getBoundingClientRect())
        .filter((r) => r.left < frame.left - 1 || r.right > frame.right + 1).length;
    });
    expect(outside).toBe(0);
  });

  test("reduced motion: guests are simply seated and catering shows the third panel; phones show the front row only, at most 6 figures, one catering panel at a time", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/book/");
    await ready(page, "booking");
    const scene = page.getByTestId("table-scene");
    for (let i = 0; i < 4; i++) await page.getByTestId("guests-plus").click();
    await expect(scene.locator(".bs-guest[data-state]")).toHaveCount(0);
    expect(await scene.locator(".bs-guest .bs-sit").first().evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
    await expect(scene.locator('[data-row="1"]').first()).toBeHidden();
    const box = (await scene.boundingBox())!;
    expect(Math.round(box.height)).toBe(240);
    expect(Math.round(box.width)).toBe(390);
    expect(await scene.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(247, 243, 234)");
    const form = (await page.getByTestId("booking-form").boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(form.y);
    // a party on a phone: six figures at most
    await page.goto("/book/?type=function");
    await ready(page, "function");
    for (let i = 0; i < 20; i++) await page.getByTestId("people-plus").click();
    await expect(page.getByTestId("function-scene")).toHaveAttribute("data-drawn", "6");
    // catering, reduced motion: the third panel, static; on phones the panels cross-fade (no pan)
    await page.goto("/book/?type=catering");
    await ready(page, "catering");
    const pan = page.getByTestId("scene-pan");
    await expect(pan).toHaveAttribute("data-panel", "2");
    expect(await pan.evaluate((el) => getComputedStyle(el).transform)).toBe("none");
    expect(await page.locator('.bs-panel[data-panel="2"]').evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
    expect(await page.locator('.bs-panel[data-panel="0"]').evaluate((el) => getComputedStyle(el).opacity)).toBe("0");
  });
});
