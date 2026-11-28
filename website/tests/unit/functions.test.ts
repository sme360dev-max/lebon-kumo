import { describe, expect, it } from "vitest";
import { type EnquiryInput, enquirySummary, formatPP, menuRef, packages, platters, plattersFor, toHalfDollar, validateEnquiry } from "@/lib/functions";

describe("functions & catering pricing (demo)", () => {
  it("prices every package from real menu items, to the nearest 50c", () => {
    const byId = Object.fromEntries(packages.map((p) => [p.id, p.perPerson]));
    // Banana Bread 10.24 + Cappuccino 5.64 = 15.88
    expect(byId["morning-tea"]).toBe(16);
    // Labneh Eggs 22.89 + Cappuccino 5.64 = 28.53
    expect(byId["brunch-table"]).toBe(28.5);
    // Caesar Salad 25.19 + Flat White 5.64 + Banana Bread 10.24 = 41.07
    expect(byId["long-lunch"]).toBe(41);
    expect(packages.map((p) => p.name)).toEqual(["Morning Tea", "Brunch Table", "Long Lunch"]);
  });

  it("prices every platter per person from its serve", () => {
    const byId = Object.fromEntries(platters.map((p) => [p.id, p.perPerson]));
    // 0.5 x 13.69 + 0.5 x 15.99 = 14.84
    expect(byId["sandwich-bagel"]).toBe(15);
    expect(byId.croissant).toBe(12.5); // 12.54
    // 0.5 x 10.24 + 0.5 x 11.39 = 10.815
    expect(byId.sweets).toBe(11);
    // 0.34 x 13.69 + 0.33 x 12.54 + 0.33 x 10.24 = 12.17
    expect(byId.mixed).toBe(12);
    expect(platters.map((p) => p.name)).toEqual(["Sandwich & Bagel", "Croissant", "Sweets", "Mixed"]);
  });

  it("only uses items that are on the menu, and says so in the price label", () => {
    expect(() => menuRef("Coffee/Unicorn Latte")).toThrow(/not on the menu/);
    expect(menuRef("Coffee/Cappuccino").price).toBe(5.64);
    expect(toHalfDollar(15.88)).toBe(16);
    expect(toHalfDollar(14.74)).toBe(14.5);
    expect(formatPP(16)).toBe("from $16 pp");
    expect(formatPP(12.5)).toBe("from $12.50 pp");
  });

  it("works out how many platters feed a group", () => {
    expect(plattersFor(10)).toBe(1);
    expect(plattersFor(11)).toBe(2);
    expect(plattersFor(30)).toBe(3);
  });
});

describe("quote requests", () => {
  const fn: EnquiryInput = { kind: "function", people: 20, date: "2026-12-05", time: "10:00", phone: "0412 345 678", email: "", notes: "", occasion: "birthday", packageId: "brunch-table" };
  const cat: EnquiryInput = { kind: "catering", people: 30, date: "2026-12-05", time: "11:00", phone: "0412345678", email: "", notes: "Two vegetarian", method: "pick-up", platters: { croissant: 2, sweets: 1 } };

  it("accepts a complete function or catering request", () => {
    expect(validateEnquiry(fn)).toEqual({});
    expect(validateEnquiry(cat)).toEqual({});
  });

  it("keeps functions to 9–40 guests and catering to at least 10 people", () => {
    expect(validateEnquiry({ ...fn, people: 8 }).people).toMatch(/start at 9 guests/);
    expect(validateEnquiry({ ...fn, people: 9 }).people).toBeUndefined();
    expect(validateEnquiry({ ...fn, people: 41 }).people).toMatch(/please call/);
    expect(validateEnquiry({ ...cat, people: 8 }).people).toMatch(/start at 10 people/);
  });

  it("needs a day, a time, a phone number, a package or a platter", () => {
    const errors = validateEnquiry({ ...fn, date: "", time: "", phone: "", packageId: "nope", occasion: "" });
    expect(Object.keys(errors).sort()).toEqual(["date", "occasion", "package", "phone", "time"]);
    expect(validateEnquiry({ ...cat, platters: { croissant: 0 } }).platters).toBeDefined();
    expect(validateEnquiry({ ...fn, phone: "123" }).phone).toMatch(/Australian/);
    expect(validateEnquiry(fn, () => true).date).toMatch(/passed/);
  });

  it("summarises a request in one line", () => {
    expect(enquirySummary(fn)).toBe("Birthday for 20 guests, Brunch Table package");
    expect(enquirySummary(cat)).toBe("Platters for 30 people, pick-up");
  });
});
