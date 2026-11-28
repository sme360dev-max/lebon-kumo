import { describe, expect, it } from "vitest";
import {
  MAX_QTY,
  addItem,
  cartTotalCents,
  countItems,
  formatCents,
  removeItem,
  sanitizeCart,
  setQty,
  toCents,
  type Cart,
} from "@/lib/cart";
import { menuItem, menuItems } from "@/lib/content";

const prices: Record<string, number> = { a: 26.33, b: 25.19, c: 12.65, d: 0.1, e: 0.2 };
const priceOf = (id: string) => prices[id];

describe("cart maths", () => {
  it("adds a new line and increments an existing one", () => {
    let cart: Cart = [];
    cart = addItem(cart, "a");
    cart = addItem(cart, "b", 2);
    cart = addItem(cart, "a");
    expect(cart).toEqual([
      { id: "a", qty: 2 },
      { id: "b", qty: 2 },
    ]);
    expect(countItems(cart)).toBe(4);
  });

  it("does not mutate the cart it was given", () => {
    const cart: Cart = [{ id: "a", qty: 1 }];
    const next = addItem(cart, "a");
    expect(cart).toEqual([{ id: "a", qty: 1 }]);
    expect(next).not.toBe(cart);
  });

  it("ignores zero, negative and fractional-below-one adds", () => {
    const cart: Cart = [{ id: "a", qty: 1 }];
    expect(addItem(cart, "a", 0)).toBe(cart);
    expect(addItem(cart, "b", -3)).toBe(cart);
    expect(addItem(cart, "b", 0.4)).toBe(cart);
  });

  it("caps a line at the maximum quantity", () => {
    let cart: Cart = [];
    cart = addItem(cart, "a", 15);
    cart = addItem(cart, "a", 15);
    expect(cart[0].qty).toBe(MAX_QTY);
    expect(setQty(cart, "a", 999)[0].qty).toBe(MAX_QTY);
  });

  it("sets an exact quantity and removes the line at zero", () => {
    const cart: Cart = [
      { id: "a", qty: 2 },
      { id: "b", qty: 1 },
    ];
    expect(setQty(cart, "a", 5)).toEqual([
      { id: "a", qty: 5 },
      { id: "b", qty: 1 },
    ]);
    expect(setQty(cart, "a", 0)).toEqual([{ id: "b", qty: 1 }]);
    expect(setQty(cart, "b", -1)).toEqual([{ id: "a", qty: 2 }]);
    expect(setQty(cart, "c", 3)).toContainEqual({ id: "c", qty: 3 });
  });

  it("removes a line", () => {
    expect(removeItem([{ id: "a", qty: 2 }], "a")).toEqual([]);
    expect(removeItem([{ id: "a", qty: 2 }], "zzz")).toEqual([{ id: "a", qty: 2 }]);
  });

  it("totals in whole cents with no floating point drift", () => {
    const cart: Cart = [
      { id: "a", qty: 1 },
      { id: "b", qty: 1 },
    ];
    expect(cartTotalCents(cart, priceOf)).toBe(5152);
    expect(formatCents(cartTotalCents(cart, priceOf))).toBe("$51.52");
    // the classic 0.1 + 0.2 case
    expect(
      cartTotalCents(
        [
          { id: "d", qty: 1 },
          { id: "e", qty: 1 },
        ],
        priceOf,
      ),
    ).toBe(30);
    expect(cartTotalCents([{ id: "c", qty: 3 }], priceOf)).toBe(3795);
  });

  it("ignores lines with no known price when totalling", () => {
    expect(cartTotalCents([{ id: "ghost", qty: 4 }, { id: "c", qty: 1 }], priceOf)).toBe(1265);
    expect(cartTotalCents([], priceOf)).toBe(0);
  });

  it("converts prices to cents by rounding", () => {
    expect(toCents(26.33)).toBe(2633);
    expect(toCents(6.9)).toBe(690);
    expect(toCents(4.37)).toBe(437);
  });

  it("rebuilds a cart from untrusted storage", () => {
    const known = (id: string) => id in prices;
    expect(sanitizeCart("nope", known)).toEqual([]);
    expect(sanitizeCart(null, known)).toEqual([]);
    expect(
      sanitizeCart(
        [
          { id: "a", qty: 2 },
          { id: "a", qty: 1 },
          { id: "ghost", qty: 1 },
          { id: "b", qty: "3" },
          { id: "c", qty: Number.NaN },
          { id: "c", qty: -2 },
          null,
          { id: 7, qty: 1 },
          { id: "b", qty: 500 },
        ],
        known,
      ),
    ).toEqual([
      { id: "a", qty: 3 },
      { id: "b", qty: MAX_QTY },
    ]);
  });
});

describe("cart against the real menu", () => {
  it("every menu item has a unique id and a positive price", () => {
    const ids = menuItems.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(menuItems.every((item) => item.price > 0)).toBe(true);
  });

  it("totals real items exactly", () => {
    const cart: Cart = [
      { id: "iced--iced-matcha", qty: 2 }, // 11.39
      { id: "all-day-breakfast--chilli-eggs", qty: 1 }, // 25.19
      { id: "signature-sips--berry-bliss", qty: 3 }, // 12.65
    ];
    const total = cartTotalCents(cart, (id) => menuItem(id)?.price);
    expect(total).toBe(2 * 1139 + 2519 + 3 * 1265);
    expect(formatCents(total)).toBe("$85.92");
  });
});
