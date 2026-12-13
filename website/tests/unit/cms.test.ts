import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import businessJson from "@/data/business.json";
import copyJson from "@/data/copy.json";
import { type CmsContent, withCms } from "@/lib/cms";
import { bookingDays } from "@/lib/booking";
import { SCHEMA_FILE, buildSchema } from "../../scripts/build-content-schema.mjs";
import { cropBox, picturesOf } from "../../scripts/pull-content.mjs";

const content = (changes: Partial<CmsContent>): CmsContent => ({ version: "v1", text: {}, menu: {}, images: {}, ...changes });

/** the content modules, loaded with this content in place of the admin's */
async function load(changes: Partial<CmsContent>) {
  vi.resetModules();
  vi.stubEnv("CMS_CONTENT", JSON.stringify(content(changes)));
  return { ...(await import("@/lib/content")), ...(await import("@/lib/functions")) };
}
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("the admin's copy of the fields", () => {
  it("is up to date (npm run content:schema)", async () => {
    expect(JSON.parse(readFileSync(SCHEMA_FILE, "utf8"))).toEqual(JSON.parse(JSON.stringify(await buildSchema())));
  });
});

describe("withCms", () => {
  it("changes a line and leaves the file alone", () => {
    const out = withCms("copy", copyJson, content({ text: { "copy.home.story.0": "Coffee" } }));
    expect(out.home.story[0]).toBe("Coffee");
    expect(copyJson.home.story[0]).toBe("Brunch");
  });
  it("ignores keys this version doesn't have", () => {
    expect(withCms("business", businessJson, content({ text: { "business.gone.value": "x", "copy.bar": "y" } }))).toEqual(businessJson);
  });
});

describe("the café's photos", () => {
  it("keeps the chosen part", () => {
    expect(cropBox(3000, 2000, [1, 1], [0.5, 0.5])).toEqual({ left: 500, top: 0, width: 2000, height: 2000 });
    expect(cropBox(1000, 2000, [1, 1], [0.5, 1])).toEqual({ left: 0, top: 1000, width: 1000, height: 1000 });
  });
  it("makes every picture the page shows from one upload", () => {
    const { images } = JSON.parse(readFileSync("cms/fields.json", "utf8"));
    expect(picturesOf("home-brunch", images).map((p: { id: string }) => p.id)).toEqual(["ig-brunch-p", "ig-brunch-s"]);
    expect(picturesOf("about-pour", images).map((p: { id: string }) => p.id)).toEqual(["about-pour"]);
    expect(picturesOf("dish--coffee--flat-white", images)).toHaveLength(1);
    expect(picturesOf("gone", images)).toEqual([]);
  });
});

describe("the whole site with the café's content", () => {
  it("shows renamed dishes everywhere under the same id", async () => {
    const plain = await load({});
    const menu = Object.fromEntries(plain.menuItems.map((item) => [item.id, { name: `${item.name} (new)` }]));
    const site = await load({ menu });
    expect(site.menuItems.map((item) => item.id)).toEqual(plain.menuItems.map((item) => item.id));
    expect(site.menuItems.every((item) => item.name.endsWith("(new)"))).toBe(true);
    expect(site.heroDrinks.length).toBe(plain.heroDrinks.length);
  });
  it("uses the café's photos, address and hours", async () => {
    const photo = { file: "/cms/x", widths: [480], width: 480, height: 480, alt: "Our counter", source: "client" as const, demo: true as const };
    const id = (await load({})).menuItems[0].id;
    const site = await load({
      images: { "about-brunch": photo, "home-link-menu": photo, [`dish--${id}`]: photo },
      text: { "business.address": "1 Test St, Adelaide", "business.opening_hours": [{ days: "Sunday", open: "8:00am", close: "1:00pm" }] },
    });
    expect(site.image("about-brunch").alt).toBe("Our counter");
    expect(site.placedImage("home-link-menu", "photo-chilli-eggs").file).toBe("/cms/x");
    expect(site.menuItems[0].photo?.file).toBe("/cms/x");
    expect(site.business.mapsUrl).toContain(encodeURIComponent("1 Test St, Adelaide"));
    expect(site.business.hours).toBe("Sun 8:00am – 1:00pm");
    const open = bookingDays(new Date(2026, 10, 30, 9), 14, (weekday) => site.business.week[weekday] !== null).filter((day) => !day.disabled);
    expect(open).toHaveLength(2);
  });
  it("refuses content that would break a page", async () => {
    await expect(load({ text: { "copy.home.kicker": null } })).rejects.toThrow();
  });
});
