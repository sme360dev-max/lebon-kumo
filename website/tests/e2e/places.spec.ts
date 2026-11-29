import { expect, test } from "@playwright/test";
import business from "../../src/data/business.json";

test.describe("about: the good, taken literally", () => {
  test("the copy, exactly; photos A1-A7 only (no video, no old stills); never 'short for Lebanon', never 'Lé Bon'", async ({ page }) => {
    await page.goto("/about/");
    await expect(page.locator(".about-kicker")).toHaveText("LE BON · DERNANCOURT, SA");
    await expect(page.locator("h1")).toHaveText("It means the good.We took it literally.");
    await expect(page.locator("h1 span")).toHaveCSS("color", "rgb(47, 110, 153)");
    await expect(page.locator(".about-intro")).toHaveText(
      "A coffee house and licensed bar in Dernancourt Shopping Centre, run by Wael and Jomana: specialty coffee, an all-day brunch with a Lebanese touch, and a cabinet filled fresh every morning.",
    );
    const story = page.getByTestId("about-story");
    await expect(story.locator(".about-label")).toHaveText("OUR STORY");
    await expect(story.locator("h2")).toHaveText("A name with two meanings.");
    await expect(story.locator(".about-copy")).toHaveText(
      "In French, le bon means “the good”. It’s also a nod to Lebanon, and the flavours behind the menu. Rima helped shape it: the brunch you know, seasoned the Lebanese way.",
    );
    const dayHead = page.getByTestId("about-day");
    await expect(dayHead.locator(".about-label")).toHaveText("A DAY AT LE BON");
    await expect(dayHead.locator("h2")).toHaveText("From first pour to last call.");
    await expect(dayHead.locator(".about-split .about-copy")).toHaveText("Doors open at 7:30. Here’s how the day goes.");
    const statement = page.getByTestId("about-statement");
    await expect(statement.locator("h2")).toHaveText("Brunch you know. Seasoned the Lebanese way.");
    await expect(statement.locator(".about-copy")).toHaveText(
      "The menu keeps the classics and seasons them the way they eat at home: labneh under the eggs, za’atar on the bread, pomegranate where it belongs.",
    );
    await expect(page.getByTestId("about-band").locator("h3")).toHaveText(["Coffee", "Kitchen", "Bar"]);
    await expect(page.locator("#about-hello")).toHaveText("Come say hello.");
    await expect(page.getByTestId("about-address")).toHaveText(business.address);
    await expect(page.getByTestId("about-hours")).toHaveText("Open daily 7:30am – 4:00pm");
    await expect(page.getByTestId("about-directions")).toHaveAttribute("href", /google\.[a-z.]+\/maps|maps\.app\.goo\.gl|goo\.gl\/maps/);
    await expect(page.getByTestId("about-book")).toHaveAttribute("href", /\/book\/?$/);
    const body = (await page.locator("main").textContent()) ?? "";
    expect(body).not.toMatch(/short for Lebanon/i);
    expect(body).not.toContain("Lé Bon");
    expect(await page.locator('meta[name="description"]').getAttribute("content")).not.toMatch(/short for Lebanon/i);
    // only A1-A7, once each: no video, none of the old stills (the band's face outline is decoration)
    await expect(page.locator("main video")).toHaveCount(0);
    const sources = await page.locator("main picture img").evaluateAll((imgs) => imgs.map((img) => (img.getAttribute("src") ?? "").match(/about-([a-z0-9]+)-v2-\d+\.webp$/)?.[1]));
    expect(sources).toEqual(["brunch", "pour", "0730", "1000", "1230", "1500", "spread"]);
    expect(await page.locator(".aday-photo img").first().getAttribute("loading")).toBe("lazy");
  });

  test("plain scrolling: nothing pinned or sticky, nothing sideways; every wheel tick moves the page, top to footer (1440x900 and 1280x720)", async ({ page }) => {
    for (const [width, height] of [
      [1440, 900],
      [1280, 720],
    ]) {
      await page.setViewportSize({ width, height });
      await page.goto("/about/");
      await page.locator(".about[data-armed]").waitFor();
      // round 8's pinned walk is gone
      await expect(page.locator("[data-testid=day-pin], [data-testid=day-track], [data-testid=day-marker], .aday-sticky, .aday-progress")).toHaveCount(0);
      const odd = await page.evaluate(() =>
        [...document.querySelectorAll("main.about *")]
          .filter((el) => {
            const cs = getComputedStyle(el);
            return cs.position === "sticky" || cs.position === "fixed" || ["scroll", "auto"].includes(cs.overflowX);
          })
          .map((el) => el.className.toString())
          .filter((name) => !/site-header|nav-pill|account|cart/.test(name)),
      );
      expect(odd).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      // wheel from the top to the footer: the page moves by the tick, every time
      await page.mouse.move(width / 2, height / 2);
      const end = await page.evaluate(() => (document.querySelector("footer") as HTMLElement).getBoundingClientRect().top + window.scrollY - window.innerHeight);
      let last = 0;
      let stuck = 0;
      for (let tick = 0; tick < 80 && last < end - 4; tick++) {
        await page.mouse.wheel(0, 120);
        await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 2000 }).toBeGreaterThan(last);
        const now = await page.evaluate(() => window.scrollY);
        if (now - last < 100) stuck++;
        last = now;
      }
      expect(last).toBeGreaterThanOrEqual(end - 4);
      expect(stuck).toBeLessThanOrEqual(1);
    }
  });

  test("layout (1440): the opening split, an asymmetric photo row (A2 80px lower), Our story centred, four staggered cards, a 56vh band photo", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/about/");
    // the headline left, the intro right, top-aligned
    const [h1, intro] = await Promise.all([page.locator(".about-h1").boundingBox(), page.locator(".about-intro").boundingBox()]);
    expect(intro!.x).toBeGreaterThan(h1!.x + h1!.width * 0.6);
    expect(Math.abs(intro!.y - h1!.y)).toBeLessThan(24);
    expect(parseFloat(await page.locator(".about-h1").evaluate((el) => getComputedStyle(el).fontSize))).toBeCloseTo(88, 0);
    expect(parseFloat(await page.locator(".about-intro").evaluate((el) => getComputedStyle(el).fontSize))).toBeCloseTo(20, 0);
    // A1 about 64%, A2 about 32%, the same top line, A2 80px lower
    const [main, side, row] = await Promise.all([page.locator(".aphotos-main").boundingBox(), page.locator(".aphotos-side").boundingBox(), page.locator(".aphotos").boundingBox()]);
    expect(Math.abs(main!.y - side!.y)).toBeLessThan(1);
    // (of the row's own width, between the container's margins)
    const inner = side!.x + side!.width - main!.x;
    expect(row!.width).toBe(1440);
    expect(main!.width / inner).toBeCloseTo(0.64, 2);
    expect(side!.width / inner).toBeCloseTo(0.32, 2);
    expect(side!.y + side!.height - (main!.y + main!.height)).toBeCloseTo(80, -1);
    // no tilted photos
    for (const sel of [".aphotos-main", ".aphotos-side", ".aday-photo", ".astate-photo"]) expect(await page.locator(sel).first().evaluate((el) => [getComputedStyle(el).rotate, getComputedStyle(el).transform])).toEqual(["none", "none"]);
    // Our story: centred, a 64px headline, the paragraph no wider than 640px
    const story = page.getByTestId("about-story");
    const sh = (await story.locator("h2").boundingBox())!;
    expect(Math.abs(sh.x + sh.width / 2 - 720)).toBeLessThan(2);
    expect(parseFloat(await story.locator("h2").evaluate((el) => getComputedStyle(el).fontSize))).toBeCloseTo(64, 0);
    expect((await story.locator(".about-copy").boundingBox())!.width).toBeLessThanOrEqual(640);
    // four cards in one row, each starting 0 / 64 / 24 / 88px down; photo 4:5; time 40px, title 26px, line 17px
    const cards = page.getByTestId("day-card");
    await expect(cards).toHaveCount(4);
    await expect(page.getByTestId("day-time")).toHaveText(["7:30", "10:00", "12:30", "3:00"]);
    const boxes = await cards.evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).map((r) => ({ x: r.x, y: r.y, w: r.width })));
    expect(boxes.map((b) => Math.round(b.y - boxes[0].y))).toEqual([0, 64, 24, 88]);
    for (let i = 1; i < 4; i++) expect(boxes[i].x).toBeGreaterThan(boxes[i - 1].x + boxes[i - 1].w);
    const photo = (await page.locator(".aday-photo").first().boundingBox())!;
    expect(photo.width / photo.height).toBeCloseTo(0.8, 1);
    const size = (sel: string) => page.locator(sel).first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(await size(".aday-time")).toBe(40);
    expect(await size(".aday-title")).toBe(26);
    expect(await size(".aday-line")).toBeCloseTo(17, 0);
    // nothing overlaps: the time sits under its photo
    const time = (await page.getByTestId("day-time").first().boundingBox())!;
    expect(time.y).toBeGreaterThanOrEqual(photo.y + photo.height);
    // the menu links carry the menu's prices
    await expect(page.getByTestId("day-links").nth(1)).toContainText("Chilli Eggs");
    await expect(page.getByTestId("day-links").nth(1).locator("a")).toHaveAttribute("href", /\/menu\/\?item=/);
    // the shared table: full-bleed, about 56vh
    const spread = (await page.getByTestId("about-spread").boundingBox())!;
    expect(Math.round(spread.width)).toBe(1440);
    expect(spread.height / 900).toBeCloseTo(0.56, 1);
    // the navy band: three columns at 20px, one face outline at 6%, taller than the band, off its right edge
    const band = page.getByTestId("about-band");
    expect(await band.locator(".aband-cols p").first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBe(20);
    await expect(band.locator(".aband-face")).toHaveCount(1);
    expect(await band.locator(".aband-face").evaluate((el) => getComputedStyle(el).opacity)).toBe("0.06");
    const [bandBox, face] = await Promise.all([band.boundingBox(), band.locator(".aband-face").boundingBox()]);
    expect(face!.height / bandBox!.height).toBeCloseTo(1.4, 1);
    expect(face!.x + face!.width).toBeGreaterThan(1440);
  });

  test("decoration, rationed: three ink ornaments that draw once, two lamp-lit scenes beside Our story, two handwritten notes, hairlines; no gradients", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/about/");
    await page.locator(".about[data-armed]").waitFor();
    const ornaments = page.getByTestId("about-ornament");
    await expect(ornaments).toHaveCount(3);
    expect(await ornaments.evaluateAll((els) => els.map((el) => el.getAttribute("class")))).toEqual(["aorn aorn--cup", "aorn aorn--plate", "aorn aorn--glass"]);
    for (let i = 0; i < 3; i++) {
      const box = (await ornaments.nth(i).boundingBox())!;
      expect(Math.max(box.width, box.height)).toBeGreaterThanOrEqual(40);
      expect(Math.max(box.width, box.height)).toBeLessThanOrEqual(150);
    }
    // each draws itself once, as it enters the view (the ink's outline, 900ms), and then stays
    const cup = page.locator(".aorn--cup");
    await expect(cup).not.toHaveAttribute("data-shown", "");
    expect(await cup.locator(".aorn-ink").evaluate((el) => getComputedStyle(el).strokeDashoffset)).toBe("1px");
    await cup.scrollIntoViewIfNeeded();
    await expect(cup).toHaveAttribute("data-shown", "");
    expect(await cup.locator(".aorn-ink").evaluate((el) => getComputedStyle(el).transitionDuration)).toContain("0.9s");
    await expect.poll(() => cup.locator(".aorn-ink").evaluate((el) => getComputedStyle(el).strokeDashoffset)).toBe("0px");
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(200);
    await expect(cup).toHaveAttribute("data-shown", "");
    // no scroll-linked scenes any more
    await expect(page.getByTestId("about-scene")).toHaveCount(0);
    // two handwritten notes, in the home prints' hand, turned 3 degrees, no arrows
    const notes = page.locator(".about-note");
    await expect(notes).toHaveText(["the good corner", "filled fresh, every morning"]);
    expect(await notes.first().evaluate((el) => [getComputedStyle(el).rotate, getComputedStyle(el).fontFamily.includes("Caveat") || getComputedStyle(el).fontFamily.includes("caveat")])).toEqual(["-3deg", true]);
    await expect(page.locator(".about-note svg, .about-note img")).toHaveCount(0);
    // hairlines between sections, nothing else
    await expect(page.locator(".about-rule")).toHaveCount(2);
    expect(await page.locator(".about-rule").first().evaluate((el) => getComputedStyle(el).borderTopColor)).toBe("rgba(20, 39, 58, 0.15)");
    expect((await page.locator("main").textContent()) ?? "").not.toContain("◆");
    const gradients = await page.evaluate(() => [...document.querySelectorAll("main.about *")].filter((el) => /gradient/.test(getComputedStyle(el).backgroundImage)).map((el) => el.className.toString()));
    expect(gradients.filter((name) => !/site-header|nav|account|cart|pill/.test(name))).toEqual([]);
    // photos wipe in once
    const photo = page.locator(".aday-photo").first();
    await photo.scrollIntoViewIfNeeded();
    await expect(photo).toHaveAttribute("data-shown", "");
  });

  test("tablet 2 x 2, no sideways overflow at 768; phones: one column, the story scenes above and below the text, the nav pill covers nothing at the end", async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto("/about/");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(768);
    let boxes = await page.getByTestId("day-card").evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).map((r) => ({ x: Math.round(r.x), y: Math.round(r.y) })));
    expect(boxes[0].y).toBe(boxes[1].y);
    expect(boxes[2].y).toBe(boxes[3].y);
    expect(boxes[2].y).toBeGreaterThan(boxes[0].y);
    expect(boxes[0].x).toBe(boxes[2].x);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/about/");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    boxes = await page.getByTestId("day-card").evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).map((r) => ({ x: Math.round(r.x), y: Math.round(r.y) })));
    expect(new Set(boxes.map((b) => b.x)).size).toBe(1);
    for (let i = 1; i < 4; i++) expect(boxes[i].y).toBeGreaterThan(boxes[i - 1].y);
    expect(parseFloat(await page.locator(".about-h1").evaluate((el) => getComputedStyle(el).fontSize))).toBeCloseTo(44, 0);
    const story = await page.getByTestId("about-story").evaluate((el) => {
      const y = (sel: string) => el.querySelector(sel)!.getBoundingClientRect();
      return { guest: y('[data-scene="guest"]'), barista: y('[data-scene="barista"]'), label: y(".about-label"), copy: y(".about-copy") };
    });
    expect(story.guest.bottom).toBeLessThanOrEqual(story.label.top);
    expect(story.barista.top).toBeGreaterThanOrEqual(story.copy.bottom);
    expect(story.guest.width).toBeLessThanOrEqual(200);
    // the ornaments step aside on phones
    expect(await page.getByTestId("about-ornament").evaluateAll((els) => els.filter((el) => getComputedStyle(el).display !== "none").length)).toBe(0);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.mouse.wheel(0, -40);
    await page.waitForTimeout(400);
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

  for (const [w, h] of [[1440, 900], [1280, 800], [1024, 768], [768, 1024], [390, 844]] as const) {
    test(`${w}: the story scenes and the ornaments never cover a photo or any text`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await page.goto("/about/");
      const hits = await page.evaluate(() => {
        const boxes: Array<{ name: string; r: DOMRect }> = [];
        const main = document.querySelector("main.about")!;
        const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          if (!n.textContent?.trim() || n.parentElement?.closest("svg")) continue;
          const range = document.createRange();
          range.selectNodeContents(n);
          for (const r of range.getClientRects()) boxes.push({ name: n.textContent.trim().slice(0, 24), r });
        }
        main.querySelectorAll(".aphoto").forEach((el) => boxes.push({ name: el.className, r: el.getBoundingClientRect() }));
        const out: string[] = [];
        document.querySelectorAll(".sstory, .aorn").forEach((scene) => {
          if (getComputedStyle(scene).display === "none") return;
          const s = scene.getBoundingClientRect();
          const name = scene.getAttribute("data-scene") ?? scene.getAttribute("class");
          if (s.left < 0 || s.right > innerWidth) out.push(`${name} off-screen`);
          for (const { name, r } of boxes) if (r.width && s.left < r.right - 1 && s.right > r.left + 1 && s.top < r.bottom - 1 && s.bottom > r.top + 1) out.push(`${scene.getAttribute("data-scene") ?? scene.getAttribute("class")} over ${name}`);
        });
        return out;
      });
      expect(hits).toEqual([]);
    });
  }

  test("Our story: a guest and a barista under straight pendants, one each side; on entering the view the cord tugs, the bulb flickers on, the cone and the figure fade in; then they loop; leaving switches them off", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/about/");
    const scenes = page.getByTestId("story-scene");
    await expect(scenes).toHaveCount(2);
    const [guest, barista] = [page.locator('[data-scene="guest"]'), page.locator('[data-scene="barista"]')];
    await expect(guest).toHaveAttribute("data-state", "off");
    // the drawings: the straight pendant (off and lit), P2 sipping, S1 pouring at the counter
    const ids = async (el: typeof guest) => el.locator("use").evaluateAll((uses) => [...new Set(uses.map((u) => (u.getAttribute("href") ?? "").split("#")[1]))].sort());
    expect(await ids(guest)).toEqual(["P2-sip-down", "P2-sip-up", "prop-chair", "prop-pendant-on", "prop-pendant-straight", "prop-round-table"]);
    expect(await ids(barista)).toEqual(["S1-pour-a", "S1-pour-b", "prop-counter-machine", "prop-pendant-on", "prop-pendant-straight"]);
    // either side of the text, symmetrical, clear of it
    await page.getByTestId("about-story").evaluate((el) => el.scrollIntoView({ block: "center" }));
    await expect(guest).toHaveAttribute("data-state", "on");
    await expect(barista).toHaveAttribute("data-state", "on");
    const [g, b, h, c] = await Promise.all([guest.boundingBox(), barista.boundingBox(), page.locator("#about-story").boundingBox(), page.getByTestId("about-story").locator(".about-copy").boundingBox()]);
    expect(g!.x + g!.width).toBeLessThan(Math.min(h!.x, c!.x));
    expect(b!.x).toBeGreaterThan(Math.max(h!.x + h!.width, c!.x + c!.width));
    expect(Math.abs(720 - (g!.x + g!.width) - (b!.x - 720))).toBeLessThan(4);
    expect(Math.abs(g!.y - b!.y)).toBeLessThan(2);
    // the sequence: tug (300ms), flicker (400ms), the cone (500ms), the figure (500ms); the barista 500ms later
    const anim = (el: typeof guest, sel: string) => el.locator(sel).first().evaluate((n) => [getComputedStyle(n).animationName, getComputedStyle(n).animationDuration, getComputedStyle(n).animationDelay]);
    expect(await anim(guest, ".sstory-cord")).toEqual(["ss-tug", "0.3s", "0s"]);
    expect(await anim(guest, ".sstory-on")).toEqual(["ss-flicker", "0.4s", "0.3s"]);
    expect(await anim(guest, ".sstory-cone")).toEqual(["ss-cone", "0.5s", "0.7s"]);
    expect(await anim(guest, ".sstory-figure")).toEqual(["ss-rise", "0.5s", "1.2s"]);
    expect(await anim(barista, ".sstory-cord")).toEqual(["ss-tug", "0.3s", "0.5s"]);
    // lit: a flat cream cone at about 50%, no blur anywhere
    await expect.poll(() => guest.locator(".sstory-cone").evaluate((n) => getComputedStyle(n).opacity)).toBe("0.5");
    await expect(page.locator(".sstory filter, .sstory [filter]")).toHaveCount(0);
    // then the loops: the poses swap, the steam rises; the two sides are out of step
    expect(await anim(guest, ".sstory-pose--b")).toEqual(["ss-pose-b", "3.7s", expect.any(String)]);
    expect(await anim(barista, ".sstory-pose--b")).toEqual(["ss-pose-b", "3.05s", expect.any(String)]);
    expect((await anim(guest, ".sstory-steam path"))[0]).toBe("ss-steam");
    const offsets = await scenes.evaluateAll((els) => els.map((el) => (el as SVGElement).style.getPropertyValue("--loop")));
    expect(offsets[0]).not.toBe(offsets[1]);
    // leaving the view: the light goes off and the figure fades; the loops stop
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(guest).toHaveAttribute("data-state", "off");
    expect((await anim(guest, ".sstory-on"))[0]).toBe("ss-out");
    expect((await anim(guest, ".sstory-pose--b"))[0]).toBe("none");
  });

  test("reduced motion: everything is static (no wipe, no drawing, no parallax)", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/about/");
    await page.waitForTimeout(400);
    await expect(page.locator(".about[data-armed]")).toHaveCount(0);
    expect(await page.locator(".aday-photo picture").first().evaluate((el) => getComputedStyle(el).clipPath)).toBe("none");
    // the scenes show their final frame and never move
    expect(await page.locator(".aorn--cup .aorn-ink").evaluate((el) => [getComputedStyle(el).strokeDasharray, getComputedStyle(el).fillOpacity])).toEqual(["none", "1"]);
    // the story scenes: the final lit state, still
    await page.getByTestId("about-story").scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    for (const scene of await page.getByTestId("story-scene").all()) {
      await expect(scene).toHaveAttribute("data-state", "still");
      expect(await scene.locator(".sstory-on").evaluate((n) => [getComputedStyle(n).opacity, getComputedStyle(n).animationName])).toEqual(["1", "none"]);
      expect(await scene.locator(".sstory-cone").evaluate((n) => getComputedStyle(n).opacity)).toBe("0.5");
    }
    for (const sel of [".aphotos-side img", ".astate-photo img"]) expect(await page.locator(sel).evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
  });
});

test.describe("visit: finding Le Bon", () => {
  const cases = [
    ["Monday 8am", "2026-11-30T08:00:00+10:30", "true", "Open today", "7:30am–4pm", "Monday"],
    ["Monday 5pm", "2026-11-30T17:00:00+10:30", "false", "Closed for today", "opens 7:30am tomorrow", "Monday"],
    ["Sunday 7am", "2026-11-29T07:00:00+10:30", "false", "Open today", "7:30am–4pm", "Sunday"],
  ] as const;
  for (const [name, iso, open, headline, detail, weekday] of cases) {
    test(`the status is right for ${name} in Adelaide, and that day is highlighted`, async ({ page }) => {
      await page.clock.setFixedTime(new Date(iso));
      await page.goto("/visit/");
      const status = page.getByTestId("visit-status");
      await expect(status).toHaveAttribute("data-open", open);
      await expect(status.locator(".vstatus-word")).toHaveText(headline);
      await expect(status.locator(".vstatus-detail")).toHaveText(detail);
      // plain text: no dot and no red / green
      await expect(status.locator("[class*=dot]")).toHaveCount(0);
      await expect(status.locator(".vstatus-word")).toHaveCSS("color", "rgb(20, 39, 58)");
      const word = (await status.locator(".vstatus-word").boundingBox())!;
      // the detail sits on its own line under the headline, a step smaller
      const detailBox = (await status.locator(".vstatus-detail").boundingBox())!;
      expect(detailBox.y).toBeGreaterThanOrEqual(word.y + word.height - 2);
      expect(Math.abs(detailBox.x - word.x)).toBeLessThan(8);
      const sizes = await status.evaluate((el) => [".vstatus-word", ".vstatus-detail"].map((sel) => parseFloat(getComputedStyle(el.querySelector(sel)!).fontSize)));
      expect(sizes[1]).toBeLessThan(sizes[0]);
      expect(sizes[1]).toBeGreaterThan(sizes[0] * 0.5);
      const today = page.getByTestId("hours-table").locator("tr[data-today]");
      await expect(today).toHaveCount(1);
      await expect(today).toContainText(weekday);
      await expect(today).toContainText("7:30am – 4:00pm");
    });
  }

  for (const [when, iso] of [["closed", "2026-11-30T17:00:00+10:30"], ["open", "2026-11-30T08:00:00+10:30"]] as const) {
    test(`CLS 0: the status keeps its shape when it changes in the browser (${when})`, async ({ browser }) => {
      for (const width of [320, 390, 1350]) {
        // the page as served (no JS: "Open daily") and once the status is known
        const plain = await browser.newPage({ viewport: { width, height: 900 }, javaScriptEnabled: false });
        await plain.goto("/visit/");
        const served = (await plain.locator(".vmap-section").boundingBox())!.y;
        const words = await plain.locator(".vstatus-word, .vstatus-detail").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
        await plain.close();
        const live = await browser.newPage({ viewport: { width, height: 900 } });
        await live.clock.setFixedTime(new Date(iso));
        await live.goto("/visit/");
        await expect(live.getByTestId("visit-status")).toHaveAttribute("data-open", when === "open" ? "true" : "false");
        const known = (await live.locator(".vmap-section").boundingBox())!.y;
        const lines = await live.locator(".vstatus-word, .vstatus-detail").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
        expect(Math.abs(known - served), `map moved at ${width}`).toBeLessThan(1);
        expect(lines).toEqual(words); // each line keeps its one-line height
        await live.close();
      }
    });
  }

  test("the header: one-line address and the right direction links", async ({ page }) => {
    await page.goto("/visit/");
    await expect(page.locator("h1")).toHaveText("Finding Le Bon");
    await expect(page.locator(".vhead-address")).toHaveText("Shop 29, Dernancourt Shopping Centre, 832/840 Lower North East Rd, Dernancourt SA 5075");
    const query = encodeURIComponent("Le Bon Coffee House & Bar, Shop 29, 832/840 Lower North East Rd, Dernancourt SA 5075");
    await expect(page.getByTestId("link-google-maps")).toHaveAttribute("href", `https://www.google.com/maps/search/?api=1&query=${query}`);
    await expect(page.getByTestId("link-apple-maps")).toHaveAttribute("href", `https://maps.apple.com/?q=${query}`);
    await expect(page.getByTestId("link-call")).toHaveAttribute("href", "tel:+61451111440");
    await expect(page.getByTestId("hours-table").locator("tr")).toHaveCount(7);
    await expect(page.locator(".vinfo-hours")).toContainText("Public holidays may vary.");
    await expect(page.getByTestId("visit-uber")).toHaveAttribute("href", /ubereats\.com/);
    await expect(page.getByTestId("visit-book")).toHaveAttribute("href", /\/book\/?$/);
  });

  test("the map: the route draws to the pin when it scrolls into view, and the pin shows the storefront", async ({ page }) => {
    await page.goto("/visit/");
    const map = page.getByTestId("visit-map");
    const route = page.getByTestId("map-route");
    const offset = () => route.evaluate((el) => parseFloat(getComputedStyle(el).strokeDashoffset));
    await expect(map).toContainText("Lower North East Rd");
    await expect(map).toContainText("Dernancourt");
    await expect(map).toContainText("Shop 29");
    await expect(map).toContainText("Map not to scale");
    // real context only: Coles inside the centre, a compass (north up), no invented car park
    await expect(page.getByTestId("map-coles")).toHaveText("Coles");
    await expect(page.getByTestId("map-compass")).toContainText("N");
    await expect(map).not.toContainText(/car park/i);
    const sheet = (await page.locator(".vmap-sheet").boundingBox())!;
    expect(sheet.height).toBeGreaterThan(480);
    expect(sheet.height).toBeLessThan(560); // about 520px on desktop
    await map.scrollIntoViewIfNeeded();
    await expect(map).toHaveAttribute("data-drawn", "");
    await expect.poll(offset, { timeout: 6000 }).toBeLessThan(0.02); // drawn all the way
    const pin = page.getByTestId("map-pin");
    await expect.poll(() => pin.evaluate((el) => Number(getComputedStyle(el).opacity)), { timeout: 6000 }).toBe(1);
    await expect.poll(() => page.locator(".vmap-label--pin").evaluate((el) => Number(getComputedStyle(el).opacity)), { timeout: 6000 }).toBe(1);

    const card = page.getByTestId("map-card");
    await expect(card).toBeHidden();
    await pin.hover();
    await expect(card).toBeVisible();
    await expect(card.locator("img")).toHaveAttribute("src", /photo-storefront/);
    await expect(card).toContainText("Shop 29");
    await page.mouse.move(5, 5);
    await expect(card).toBeHidden();
  });

  test("reduced motion: the map is simply drawn", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/visit/");
    expect(await page.getByTestId("map-route").evaluate((el) => parseFloat(getComputedStyle(el).strokeDashoffset))).toBe(0);
    await expect(page.getByTestId("map-pin")).toHaveCSS("opacity", "1");
  });
});
