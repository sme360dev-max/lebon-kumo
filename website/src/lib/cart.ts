/**
 * Cart maths: pure functions, no browser APIs.
 * Money is added up in whole cents so totals never pick up float dust
 * (e.g. 26.33 + 25.19 must be exactly 51.52).
 */

export type CartLine = { id: string; qty: number };
export type Cart = CartLine[];

export const MAX_QTY = 20;

const clampQty = (qty: number) => Math.max(0, Math.min(MAX_QTY, Math.floor(qty)));

export function addItem(cart: Cart, id: string, qty = 1): Cart {
  const add = clampQty(qty);
  if (add === 0) return cart;
  const existing = cart.find((line) => line.id === id);
  if (!existing) return [...cart, { id, qty: add }];
  return cart.map((line) => (line.id === id ? { ...line, qty: clampQty(line.qty + add) } : line));
}

/** Set an exact quantity; zero (or less) removes the line. */
export function setQty(cart: Cart, id: string, qty: number): Cart {
  const next = clampQty(qty);
  if (next === 0) return removeItem(cart, id);
  if (!cart.some((line) => line.id === id)) return [...cart, { id, qty: next }];
  return cart.map((line) => (line.id === id ? { ...line, qty: next } : line));
}

export function removeItem(cart: Cart, id: string): Cart {
  return cart.filter((line) => line.id !== id);
}

export function countItems(cart: Cart): number {
  return cart.reduce((sum, line) => sum + line.qty, 0);
}

export const toCents = (price: number) => Math.round(price * 100);

/** Total in cents. Lines whose id has no price are ignored. */
export function cartTotalCents(cart: Cart, priceOf: (id: string) => number | undefined): number {
  return cart.reduce((sum, line) => {
    const price = priceOf(line.id);
    return price === undefined ? sum : sum + toCents(price) * line.qty;
  }, 0);
}

export function formatCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

/** Rebuild a cart from untrusted storage, dropping anything malformed or unknown. */
export function sanitizeCart(value: unknown, isKnownId: (id: string) => boolean): Cart {
  if (!Array.isArray(value)) return [];
  const merged = new Map<string, number>();
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) continue;
    const { id, qty } = entry as { id?: unknown; qty?: unknown };
    if (typeof id !== "string" || typeof qty !== "number" || !Number.isFinite(qty)) continue;
    if (!isKnownId(id)) continue;
    const next = clampQty((merged.get(id) ?? 0) + qty);
    if (next > 0) merged.set(id, next);
  }
  return [...merged].map(([id, qty]) => ({ id, qty }));
}
