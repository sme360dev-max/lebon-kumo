import { readFile } from "node:fs/promises";
import { type Page, expect, test } from "@playwright/test";

// Thursday 26 November 2026, 10:15am (local time, like lib/booking)
const THURSDAY_1015 = new Date(2026, 10, 26, 10, 15);

const open = async (page: Page, now: Date = THURSDAY_1015) => {
  await page.clock.setFixedTime(now);
  await page.goto("/book/");
  await page.locator('[data-testid="booking-form"][data-ready]').waitFor();
};
/** guests seated in the scene (in this tab) */
const seated = (page: Page) => page.getByTestId("table-scene").locator(".bs-guest").count();

const fillSentence = async (page: Page) => {
  await page.getByTestId("token-date").click();
  await page.locator('[data-day="2026-11-28"]').click();
  await page.locator('[data-slot="10:00"]').click();
  await page.getByTestId("token-name").fill("Rima Haddad");
};

test.describe("book a table: Set your table", () => {
  test("the sentence tokens edit, and the table sets itself to match", async ({ page }) => {
    await open(page);
    const scene = page.getByTestId("table-scene");
    // a line-drawn scene (no photo): two guests at a table, a tent card with a grey "Your name"
    await expect(page.locator("h1")).toHaveText("Set your table.");
    await expect(scene.locator("picture, img")).toHaveCount(0);
    await expect(scene.locator("svg use[href*='sprite.svg#prop-round-table']")).toHaveCount(1);
    await expect.poll(() => seated(page)).toBe(2);
    await expect(page.getByTestId("tent-title")).toHaveText("RESERVED");
    await expect(page.getByTestId("tent-name")).toHaveText("Your name");
    await expect(page.getByTestId("tent-name")).toHaveAttribute("data-empty", "true");

    // guests: the scene keeps count (two tables pushed together for 3-4)
    await page.getByTestId("guests-plus").click();
    await page.getByTestId("guests-plus").click();
    await expect(page.getByTestId("guests-value")).toHaveText("4 guests");
    await expect(scene).toHaveAttribute("data-guests", "4");
    await expect.poll(() => seated(page)).toBe(4);
    await expect(scene.locator("svg use[href*='sprite.svg#prop-long-table']")).toHaveCount(1);
    // a table seats up to 8: the + stops there, a guest waits at the edge and the card offers a function
    for (let i = 0; i < 5; i++) await page.getByTestId("guests-plus").click();
    await expect(page.getByTestId("guests-value")).toHaveText("8 guests");
    await expect(page.getByTestId("suggest-function")).toContainText("Tables seat up to 8. Let’s make it a function.");
    await expect(page.getByTestId("suggest-switch")).toContainText("Switch to Function");
    await expect(page.getByTestId("scene-waiting")).toHaveCount(1);
    for (let i = 0; i < 7; i++) await page.getByTestId("guests-minus").click();
    await expect(page.getByTestId("guests-value")).toHaveText("1 guest");
    await expect(page.getByTestId("scene-waiting")).toHaveCount(0);
    await expect(page.getByTestId("guests-minus")).toBeDisabled();

    // day chips, then the time chips open by themselves
    await page.getByTestId("token-date").click();
    await expect(page.getByTestId("day-chips").locator("button")).toHaveCount(14);
    await expect(page.getByTestId("day-chips").locator("button").first()).toHaveText("Today");
    await expect(page.getByTestId("day-chips").locator("button").nth(1)).toHaveText("Tomorrow");
    await page.locator('[data-day="2026-11-28"]').click();
    await expect(page.getByTestId("token-date")).toHaveText("Sat 28 Nov");
    await expect(page.getByTestId("picker-time")).toBeVisible();
    await expect(page.getByTestId("slots-morning").locator("button").first()).toHaveText("7:30am");
    await expect(page.getByTestId("slots-midday").locator("button").last()).toHaveText("3:00pm"); // last seating, an hour before close
    await page.locator('[data-slot="09:30"]').click();
    await expect(page.getByTestId("token-time")).toHaveText("9:30am");
    await expect(page.getByTestId("picker-time")).toHaveCount(0);

    // the name is written on the tent card as it is typed, with the day and time
    await page.getByTestId("token-name").fill("Rima");
    await expect(page.getByTestId("tent-name")).toHaveText("Rima");
    await expect(page.getByTestId("tent-when")).toHaveText("Sat 28 Nov · 9:30am");
    // the card stands on the table, inside the frame
    const frame = (await scene.boundingBox())!;
    const tent = (await page.getByTestId("tent-card").boundingBox())!;
    expect(tent.x).toBeGreaterThanOrEqual(frame.x);
    expect(tent.x + tent.width).toBeLessThanOrEqual(frame.x + frame.width + 1);
    expect(tent.y + tent.height).toBeLessThanOrEqual(frame.y + frame.height);
  });

  test("times already gone today are disabled, and so is today after the last seating", async ({ page }) => {
    await open(page); // 10:15am
    await page.getByTestId("token-date").click();
    await page.locator('[data-day="2026-11-26"]').click();
    await expect(page.getByTestId("token-date")).toHaveText("Thu 26 Nov");
    for (const slot of ["07:30", "09:00", "10:00"]) await expect(page.locator(`[data-slot="${slot}"]`)).toBeDisabled();
    for (const slot of ["10:30", "12:00", "15:00"]) await expect(page.locator(`[data-slot="${slot}"]`)).toBeEnabled();
    await expect(page.locator("[data-slot]")).toHaveCount(16);

    // another day: every slot is free
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("token-time")).toBeFocused();
    await page.getByTestId("token-date").click();
    await page.locator('[data-day="2026-11-27"]').click();
    await expect(page.locator("[data-slot]:disabled")).toHaveCount(0);

    // 3:30pm: today has no seating left, so the chip is disabled
    await open(page, new Date(2026, 10, 26, 15, 30));
    await page.getByTestId("token-date").click();
    await expect(page.locator('[data-day="2026-11-26"]')).toBeDisabled();
    await expect(page.locator('[data-day="2026-11-27"]')).toBeEnabled();
  });

  test("errors sit on the tokens and the first problem takes the focus", async ({ page }) => {
    await open(page);
    await page.getByTestId("booking-submit").click();
    for (const field of ["date", "time", "name", "phone"]) await expect(page.getByTestId(`error-${field}`)).toBeVisible();
    await expect(page.getByTestId("error-email")).toHaveCount(0);
    await expect(page.getByTestId("error-guests")).toHaveCount(0);
    await expect(page.getByTestId("token-date")).toBeFocused();
    await expect(page.getByTestId("token-date")).toHaveAttribute("data-invalid", "true");
    await expect(page.getByTestId("booking-confirmation")).toHaveCount(0);

    // with a day and a time, the name is the first problem
    await page.getByTestId("token-date").click();
    await page.locator('[data-day="2026-11-28"]').click();
    await page.locator('[data-slot="10:00"]').click();
    await expect(page.getByTestId("error-date")).toHaveCount(0);
    await expect(page.getByTestId("error-time")).toHaveCount(0);
    await page.getByTestId("booking-submit").click();
    await expect(page.getByTestId("token-name")).toBeFocused();

    // then the phone
    await page.getByTestId("token-name").fill("Rima Haddad");
    await page.getByLabel("Phone").fill("12345");
    await page.getByLabel(/Email/).fill("rima@");
    await expect(page.getByTestId("error-phone")).toContainText("Australian number");
    await expect(page.getByTestId("error-email")).toBeVisible();
    await page.getByTestId("booking-submit").click();
    await expect(page.getByLabel("Phone")).toBeFocused();
    await expect(page.getByTestId("booking-confirmation")).toHaveCount(0);
  });

  test("Reserve this table flips the tent card, saves the request and offers a calendar file", async ({ page }) => {
    await open(page);
    await page.getByTestId("guests-plus").click();
    await page.getByTestId("guests-plus").click();
    await fillSentence(page);
    await page.getByLabel("Phone").fill("0412 345 678");
    await expect(page.getByTestId("tent-card")).not.toHaveAttribute("data-flipped", "true");
    await page.getByTestId("booking-submit").click();

    const confirmation = page.getByTestId("booking-confirmation");
    await expect(confirmation).toBeVisible();
    await expect(confirmation).toContainText("A table for 4 guests on Sat 28 Nov at 10:00am, under the name Rima Haddad.");
    await expect(confirmation).toContainText("Request received, Rima");
    await expect(confirmation).toContainText("call you on 0412345678 to confirm");
    await expect(confirmation).toContainText("Demo only");
    // the card turns to CONFIRMED
    await expect(page.getByTestId("tent-card")).toHaveAttribute("data-flipped", "true");
    await expect(page.getByTestId("tent-title")).toHaveText("CONFIRMED");
    await expect(page.getByTestId("tent-name")).toHaveText("Rima Haddad");
    await expect(page.getByTestId("tent-when")).toHaveText("Sat 28 Nov · 10:00am");
    await expect(page.getByTestId("table-scene")).toHaveAttribute("data-guests", "4");

    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("lebon.bookings.v1") ?? "[]"));
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ name: "Rima Haddad", phone: "0412345678", guests: 4, date: "2026-11-28", time: "10:00" });

    // the calendar file
    const link = page.getByTestId("booking-ics");
    await expect(link).toHaveAttribute("download", "le-bon-table.ics");
    const [download] = await Promise.all([page.waitForEvent("download"), link.click()]);
    expect(download.suggestedFilename()).toBe("le-bon-table.ics");
    const ics = await readFile(await download.path(), "utf8");
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("DTSTART;TZID=Australia/Adelaide:20261128T100000");
    expect(ics).toContain("Table for 4 at Le Bon Coffee House & Bar");
    expect(ics).toContain("END:VCALENDAR");

    // Change details brings the sentence back as it was
    await page.getByTestId("booking-change").click();
    await expect(page.getByTestId("token-name")).toHaveValue("Rima Haddad");
    await expect(page.getByTestId("token-date")).toHaveText("Sat 28 Nov");
    await expect(page.getByTestId("tent-card")).not.toHaveAttribute("data-flipped", "true");
  });

  test("phones: the table sits above the form and the pickers open as bottom sheets", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await open(page);
    const scene = (await page.getByTestId("table-scene").boundingBox())!;
    const form = (await page.getByTestId("booking-form").boundingBox())!;
    expect(scene.y + scene.height).toBeLessThanOrEqual(form.y);
    await page.getByTestId("token-date").click();
    const panel = page.locator(".bk-tray-panel");
    await expect(panel).toBeVisible();
    await expect
      .poll(async () => {
        const box = (await panel.boundingBox())!;
        return Math.round(box.y + box.height);
      })
      .toBe(812);
    await expect(page.locator(".bk-tray")).toHaveCSS("position", "fixed");
    await page.locator('[data-day="2026-11-27"]').click();
    await page.locator('[data-slot="12:30"]').click();
    await expect(page.getByTestId("token-time")).toHaveText("12:30pm");
    await expect(page.locator(".bk-tray")).toHaveCount(0);
  });

  test("reduced motion: the card is simply turned, nothing animates", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page);
    await fillSentence(page);
    await page.getByLabel("Phone").fill("0412 345 678");
    await page.getByTestId("booking-submit").click();
    await expect(page.getByTestId("tent-card")).toHaveAttribute("data-flipped", "true");
    expect(await page.locator(".bs-card-text").evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
  });
});
