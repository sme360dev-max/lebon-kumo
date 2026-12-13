"use client";

/**
 * Site state, behind small hooks the components use.
 *
 * Two modes (lib/api `live`):
 *  - demo (no NEXT_PUBLIC_API_BASE_URL): everything lives in localStorage on the visitor's own
 *    device: no backend, no account server, no payment. The e2e tests run this way.
 *  - live: the Django backend is the source of truth for accounts, bookings, enquiries, orders and
 *    the Passport. The stores below are then a local cache of what the server last said, filled by
 *    syncAccount() (components/LiveSync.tsx). The cart stays in the browser in both modes; the
 *    server prices it when the order is placed.
 */
import { useSyncExternalStore } from "react";
import { type Cart, addItem, removeItem, sanitizeCart, setQty } from "@/lib/cart";
import { type Passport, type StampEntry, addStamp, emptyPassport, redeem, alignStampLog, removeStamp, sanitizePassport } from "@/lib/passport";
import type { Booking } from "@/lib/booking";
import { menuItem, menuItems, passportRules } from "@/lib/content";
import { type ApiErrors, api, live, tokenStore } from "@/lib/api";

type Listener = () => void;

/** live builds keep their cache under other keys, so a demo build on the same origin never mixes in */
const NS = live ? "lebon.live" : "lebon";

function createStore<T>(key: string | null, fallback: T, sanitize: (value: unknown) => T) {
  let cache: T = fallback;
  let loaded = false;
  const listeners = new Set<Listener>();

  const read = (): T => {
    if (key === null || typeof window === "undefined") return fallback;
    try {
      const raw = window.localStorage.getItem(key);
      return raw === null ? fallback : sanitize(JSON.parse(raw));
    } catch {
      return fallback;
    }
  };

  const get = (): T => {
    if (!loaded && typeof window !== "undefined") {
      cache = read();
      loaded = true;
    }
    return cache;
  };

  const set = (next: T | ((current: T) => T)) => {
    const value = typeof next === "function" ? (next as (current: T) => T)(get()) : next;
    cache = value;
    loaded = true;
    if (key !== null) {
      try {
        window.localStorage.setItem(key, JSON.stringify(value));
      } catch {
        /* storage full or blocked: keep the in-memory value */
      }
    }
    listeners.forEach((listener) => listener());
  };

  const subscribe = (listener: Listener) => {
    listeners.add(listener);
    const onStorage = (event: StorageEvent) => {
      if (key !== null && event.key === key) {
        cache = read();
        listener();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  };

  const use = () => useSyncExternalStore(subscribe, get, () => fallback);

  return { get, set, use };
}

export type Result = { ok: true } | { ok: false; error: string; errors?: ApiErrors };

/* ───────────── live menu: prices and availability edited in the admin ───────────── */

type LiveItem = { price: number; available: boolean };
const EMPTY_LIVE_MENU: Record<string, LiveItem> = {};
const liveMenuStore = createStore<Record<string, LiveItem>>(null, EMPTY_LIVE_MENU, (value) => value as Record<string, LiveItem>);

/** React: a menu item's current price (the admin's once the live menu has loaded, else menu.json's)
 *  and whether it can be ordered today. */
export function useLiveItem(id: string, fallbackPrice: number): LiveItem {
  const entry = liveMenuStore.use()[id];
  return entry ?? { price: fallbackPrice, available: true };
}
export const useLiveMenu = liveMenuStore.use;

export async function loadLiveMenu() {
  if (!live) return;
  const res = await api<{ items: { id: string; price: number; available: boolean }[] }>("/api/menu/");
  if (res.ok) liveMenuStore.set(Object.fromEntries(res.data.items.map((item) => [item.id, { price: item.price, available: item.available }])));
}

/* ───────────── cart ───────────── */

const EMPTY_CART: Cart = [];
const cartStore = createStore<Cart>(`${NS}.cart.v1`, EMPTY_CART, (value) =>
  sanitizeCart(value, (id) => menuItem(id) !== undefined),
);

export const useCart = cartStore.use;
export const cartActions = {
  add: (id: string, qty = 1) => cartStore.set((cart) => addItem(cart, id, qty)),
  setQty: (id: string, qty: number) => cartStore.set((cart) => setQty(cart, id, qty)),
  remove: (id: string) => cartStore.set((cart) => removeItem(cart, id)),
  clear: () => cartStore.set(EMPTY_CART),
};

/* ───────────── passport ───────────── */

const target = passportRules.stampsForReward;
const passportStore = createStore<Passport>(`${NS}.passport.v1`, emptyPassport, (value) =>
  sanitizePassport(value, target),
);

// what each stamp says (the item and the day): decoration only, the count above is the truth
const EMPTY_LOG: StampEntry[] = [];
const sanitizeLog = (value: unknown): StampEntry[] =>
  Array.isArray(value)
    ? value
        .filter((entry): entry is StampEntry => typeof entry === "object" && entry !== null && typeof (entry as StampEntry).item === "string" && typeof (entry as StampEntry).date === "string")
        .slice(0, target)
    : EMPTY_LOG;
const stampLogStore = createStore<StampEntry[]>(`${NS}.passport.stamps.v1`, EMPTY_LOG, sanitizeLog);
const holderStore = createStore<string>(`${NS}.passport.holder.v1`, "", (value) => (typeof value === "string" ? value.slice(0, 40) : ""));

const todayIso = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

/** Real menu items for stamps that have no purchase behind them (the demo button, older stamps). */
const STAMP_ITEMS = ["Flat White", "Iced Latte", "Chilli Eggs", "Cappuccino", "Smashed Avocado", "Iced Matcha", "Berry Bliss", "Falafel Feast"].flatMap(
  (name) => menuItems.find((item) => item.key === name)?.name ?? [],
);
export const stampFallback = (index: number): StampEntry => ({ item: STAMP_ITEMS[index % STAMP_ITEMS.length] ?? "Coffee", date: todayIso() });

type ServerPassport = { stamps: number; redeemed: number; target: number; log: StampEntry[] };
function applyPassport(passport: ServerPassport) {
  passportStore.set(sanitizePassport(passport, target));
  stampLogStore.set(sanitizeLog(passport.log));
}

export const usePassport = passportStore.use;
export const useStampLog = stampLogStore.use;
export const usePassportHolder = holderStore.use;
export const passportActions = {
  /** One purchase = one stamp. `item` is what the stamp will say. Live: the server stamps orders. */
  stamp: (item?: string) => {
    if (live) return;
    const before = passportStore.get();
    const after = addStamp(before, target);
    if (after === before) return;
    passportStore.set(after);
    const log = alignStampLog(stampLogStore.get(), after.stamps - 1, stampFallback);
    stampLogStore.set([...log, item ? { item, date: todayIso() } : stampFallback(after.stamps - 1)]);
  },
  redeem: async (): Promise<Result> => {
    if (live) {
      const res = await api<{ passport: ServerPassport }>("/api/passport/redeem/", { method: "POST" });
      if (!res.ok) return { ok: false, error: res.error };
      applyPassport(res.data.passport);
      return { ok: true };
    }
    const before = passportStore.get();
    const after = redeem(before, target);
    if (after === before) return { ok: false, error: "Your card isn't full yet." };
    passportStore.set(after);
    stampLogStore.set(EMPTY_LOG);
    return { ok: true };
  },
  /** demo tools (hidden in live mode) */
  undo: () => {
    if (live) return;
    const after = removeStamp(passportStore.get());
    passportStore.set(after);
    stampLogStore.set(stampLogStore.get().slice(0, after.stamps));
  },
  load: (stamps: number) => {
    if (live) return;
    passportStore.set((passport) => ({ ...passport, stamps: Math.max(0, Math.min(target, Math.floor(stamps))) }));
    stampLogStore.set(EMPTY_LOG);
  },
  reset: () => {
    if (live) return;
    passportStore.set(emptyPassport);
    stampLogStore.set(EMPTY_LOG);
  },
  setHolder: (name: string) => holderStore.set(name.slice(0, 40)),
};

/* ───────────── bookings ───────────── */

export type SavedBooking = Booking & { reference: string; createdAt: string; statusLabel?: string };

const EMPTY_BOOKINGS: SavedBooking[] = [];
const bookingStore = createStore<SavedBooking[]>(`${NS}.bookings.v1`, EMPTY_BOOKINGS, (value) =>
  Array.isArray(value)
    ? value.filter(
        (entry): entry is SavedBooking =>
          typeof entry === "object" && entry !== null && typeof (entry as SavedBooking).reference === "string",
      )
    : EMPTY_BOOKINGS,
);

export const useBookings = bookingStore.use;
export function saveBooking(booking: Booking): SavedBooking {
  const saved: SavedBooking = {
    ...booking,
    reference: `LB-${Date.now().toString(36).toUpperCase().slice(-6)}`,
    createdAt: new Date().toISOString(),
  };
  bookingStore.set((list) => [saved, ...list].slice(0, 20));
  return saved;
}

/** Send a table request: to the café (live), or kept in this browser (demo). */
export async function submitBooking(booking: Booking): Promise<{ ok: true; saved: SavedBooking } | { ok: false; error: string; errors: ApiErrors }> {
  if (!live) return { ok: true, saved: saveBooking(booking) };
  const res = await api<{ booking: SavedBooking }>("/api/bookings/", { body: booking });
  if (!res.ok) return { ok: false, error: res.error, errors: res.errors };
  bookingStore.set((list) => [res.data.booking, ...list.filter((b) => b.reference !== res.data.booking.reference)].slice(0, 20));
  return { ok: true, saved: res.data.booking };
}

/* ───────────── function & catering enquiries (quote requests) ───────────── */

/** A quote request: nothing is confirmed, the café calls back with a quote. */
export type SavedEnquiry = {
  kind: "function" | "catering";
  reference: string;
  createdAt: string;
  statusLabel?: string;
  /** one line for lists, e.g. "Birthday for 20 guests, Brunch Table package" */
  summary: string;
  people: number;
  date: string;
  time: string;
  phone: string;
  email: string;
  notes: string;
  /** what was chosen: a package, or platters and their quantities */
  details: Record<string, string | number>;
};

const EMPTY_ENQUIRIES: SavedEnquiry[] = [];
const enquiryStore = createStore<SavedEnquiry[]>(`${NS}.enquiries.v1`, EMPTY_ENQUIRIES, (value) =>
  Array.isArray(value)
    ? value.filter(
        (entry): entry is SavedEnquiry =>
          typeof entry === "object" &&
          entry !== null &&
          typeof (entry as SavedEnquiry).reference === "string" &&
          ((entry as SavedEnquiry).kind === "function" || (entry as SavedEnquiry).kind === "catering"),
      )
    : EMPTY_ENQUIRIES,
);

export const useEnquiries = enquiryStore.use;
export function saveEnquiry(enquiry: Omit<SavedEnquiry, "reference" | "createdAt">): SavedEnquiry {
  const saved: SavedEnquiry = {
    ...enquiry,
    reference: `LQ-${Date.now().toString(36).toUpperCase().slice(-6)}`,
    createdAt: new Date().toISOString(),
  };
  enquiryStore.set((list) => [saved, ...list].slice(0, 20));
  return saved;
}

export async function submitEnquiry(
  enquiry: Omit<SavedEnquiry, "reference" | "createdAt">,
): Promise<{ ok: true; saved: SavedEnquiry } | { ok: false; error: string; errors: ApiErrors }> {
  if (!live) return { ok: true, saved: saveEnquiry(enquiry) };
  const res = await api<{ enquiry: SavedEnquiry }>("/api/enquiries/", { body: enquiry });
  if (!res.ok) return { ok: false, error: res.error, errors: res.errors };
  enquiryStore.set((list) => [res.data.enquiry, ...list.filter((e) => e.reference !== res.data.enquiry.reference)].slice(0, 20));
  return { ok: true, saved: res.data.enquiry };
}

/* ───────────── pickup orders (live) ───────────── */

export type OrderLine = { id: string; name: string; qty: number; priceCents: number; subtotalCents: number };
export type SavedOrder = { reference: string; createdAt: string; status: string; statusLabel: string; lines: OrderLine[]; totalCents: number; notes: string };

const EMPTY_ORDERS: SavedOrder[] = [];
const orderStore = createStore<SavedOrder[]>(`${NS}.orders.v1`, EMPTY_ORDERS, (value) => (Array.isArray(value) ? (value as SavedOrder[]) : EMPTY_ORDERS));
export const useOrders = orderStore.use;

export type PlacedOrder = { stamped: boolean; stamps: number; reference?: string; totalCents?: number };

/**
 * Place the cart as an order. Demo: one stamp, the cart clears, nothing is sent.
 * Live: a pickup order for the café (paid at the counter), priced by the server, stamped by it.
 */
export async function placeOrder(cart: Cart): Promise<({ ok: true } & PlacedOrder) | { ok: false; error: string }> {
  if (!live) {
    const before = passportStore.get().stamps;
    passportActions.stamp(menuItem(cart[0]?.id ?? "")?.name);
    cartActions.clear();
    const stamped = before < target;
    return { ok: true, stamped, stamps: stamped ? before + 1 : before };
  }
  const res = await api<{ order: SavedOrder; stamped: boolean; passport: ServerPassport }>("/api/orders/", {
    body: { lines: cart.map((line) => ({ id: line.id, qty: line.qty })) },
  });
  if (!res.ok) {
    if (res.status === 401) signedOut();
    // a price or availability changed since the page loaded
    if (res.status === 409 || res.status === 400) void loadLiveMenu();
    return { ok: false, error: res.error };
  }
  applyPassport(res.data.passport);
  orderStore.set((list) => [res.data.order, ...list].slice(0, 20));
  cartActions.clear();
  return { ok: true, stamped: res.data.stamped, stamps: res.data.passport.stamps, reference: res.data.order.reference, totalCents: res.data.order.totalCents };
}

/* ───────────── account ───────────── */

/** The signed-in person. phone and birthday are optional profile details; `since` is the day the
 *  account was made (YYYY-MM-DD), for "Member since" on the /login ticket. */
export type Account = { name: string; email: string; phone?: string; birthday?: string; since?: string };
type StoredUser = Account & { passwordHash: string };

const optionalText = (value: unknown, max: number) => (typeof value === "string" && value.trim() ? value.trim().slice(0, max) : undefined);
const cleanAccount = (value: Partial<Account>): Account => ({
  name: String(value.name ?? "").slice(0, 60),
  email: String(value.email ?? "").slice(0, 120),
  ...(optionalText(value.phone, 20) ? { phone: optionalText(value.phone, 20) } : {}),
  ...(/^\d{4}-\d{2}-\d{2}$/.test(String(value.birthday ?? "")) ? { birthday: String(value.birthday) } : {}),
  ...(/^\d{4}-\d{2}-\d{2}$/.test(String(value.since ?? "")) ? { since: String(value.since) } : {}),
});

const usersStore = createStore<StoredUser[]>("lebon.users.v1", [], (value) =>
  Array.isArray(value)
    ? value.filter(
        (user): user is StoredUser =>
          typeof user === "object" &&
          user !== null &&
          typeof (user as StoredUser).email === "string" &&
          typeof (user as StoredUser).passwordHash === "string",
      )
    : [],
);

const sessionStore = createStore<Account | null>(`${NS}.session.v1`, null, (value) => {
  if (typeof value !== "object" || value === null) return null;
  const { name, email } = value as Partial<Account>;
  return typeof name === "string" && typeof email === "string" ? cleanAccount(value as Partial<Account>) : null;
});

export const useAccount = sessionStore.use;

/** Demo-only: the password never leaves the browser and is stored as a salted SHA-256 digest. */
async function digest(email: string, password: string): Promise<string> {
  const bytes = new TextEncoder().encode(`lebon-demo:${email.toLowerCase()}:${password}`);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const publicPart = (user: StoredUser): Account => cleanAccount({ name: user.name, email: user.email, phone: user.phone, birthday: user.birthday, since: user.since });

type Dashboard = { account: Account; passport: ServerPassport; bookings: SavedBooking[]; enquiries: SavedEnquiry[]; orders: SavedOrder[] };

/** Live: forget the member on this device (their data stays on the server). */
function signedOut() {
  tokenStore.set(null);
  sessionStore.set(null);
  passportStore.set(emptyPassport);
  stampLogStore.set(EMPTY_LOG);
  bookingStore.set(EMPTY_BOOKINGS);
  enquiryStore.set(EMPTY_ENQUIRIES);
  orderStore.set(EMPTY_ORDERS);
}

/** Live: refresh the member's account, Passport, bookings and orders from the server. */
export async function syncAccount(): Promise<void> {
  if (!live || !tokenStore.get()) return;
  const res = await api<Dashboard>("/api/account/dashboard/");
  if (!res.ok) {
    if (res.status === 401) signedOut();
    return;
  }
  sessionStore.set(cleanAccount(res.data.account));
  applyPassport(res.data.passport);
  bookingStore.set(res.data.bookings);
  enquiryStore.set(res.data.enquiries);
  orderStore.set(res.data.orders);
}

async function liveSignIn(path: string, body: Record<string, string>): Promise<Result> {
  const res = await api<{ token: string; account: Account; passport?: ServerPassport }>(path, { body });
  if (!res.ok) return { ok: false, error: res.error, errors: res.errors };
  tokenStore.set(res.data.token);
  sessionStore.set(cleanAccount(res.data.account));
  if (res.data.passport) applyPassport(res.data.passport);
  await syncAccount();
  return { ok: true };
}

export const accountActions = {
  async signUp(name: string, email: string, password: string, birthday?: string): Promise<Result> {
    if (live) return liveSignIn("/api/account/register/", { name: name.trim(), email: email.trim(), password, ...(birthday ? { birthday } : {}) });
    const key = email.trim().toLowerCase();
    if (usersStore.get().some((user) => user.email === key)) {
      return { ok: false, error: "There's already a demo account with that email on this device. Try signing in." };
    }
    const passwordHash = await digest(key, password);
    const since = todayIso();
    usersStore.set((users) => [...users, { name: name.trim(), email: key, passwordHash, since, ...(birthday ? { birthday } : {}) }]);
    sessionStore.set(cleanAccount({ name: name.trim(), email: key, since, birthday }));
    return { ok: true };
  },
  async logIn(email: string, password: string): Promise<Result> {
    if (live) return liveSignIn("/api/account/login/", { email: email.trim(), password });
    const key = email.trim().toLowerCase();
    const user = usersStore.get().find((entry) => entry.email === key);
    if (!user || user.passwordHash !== (await digest(key, password))) {
      return { ok: false, error: "That email and password don't match a demo account on this device." };
    }
    // accounts made before "since" was recorded: from this first sign-in on
    if (!user.since) {
      user.since = todayIso();
      usersStore.set((users) => users.map((entry) => (entry.email === key ? { ...entry, since: user.since } : entry)));
    }
    sessionStore.set(publicPart(user));
    return { ok: true };
  },
  async logOut(): Promise<void> {
    if (live) {
      void api("/api/account/logout/", { method: "POST", timeoutMs: 8000 });
      signedOut();
      return;
    }
    sessionStore.set(null);
  },
  /** Profile edits: name, email, phone, birthday. The email stays unique. */
  async updateProfile(patch: Partial<Account>): Promise<Result> {
    const current = sessionStore.get();
    if (!current) return { ok: false, error: "Please sign in first." };
    const next = cleanAccount({ ...current, ...patch, email: (patch.email ?? current.email).trim().toLowerCase() });
    if (next.name.trim().length < 2) return { ok: false, error: "Please tell us your name." };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(next.email)) return { ok: false, error: "Enter a valid email address." };
    if (live) {
      // phone and birthday are sent even when empty, so a cleared field is really cleared
      const res = await api<{ account: Account }>("/api/account/me/", {
        method: "PATCH",
        body: { name: next.name, email: next.email, phone: next.phone ?? "", birthday: next.birthday ?? "" },
      });
      if (!res.ok) {
        if (res.status === 401) signedOut();
        return { ok: false, error: res.error, errors: res.errors };
      }
      sessionStore.set(cleanAccount(res.data.account));
      return { ok: true };
    }
    if (next.email !== current.email && usersStore.get().some((user) => user.email === next.email)) {
      return { ok: false, error: "Another demo account on this device already uses that email." };
    }
    usersStore.set((users) =>
      users.map((user) => {
        if (user.email !== current.email) return user;
        // phone and birthday are replaced, not merged, so a cleared field is really cleared
        return { ...next, since: user.since, passwordHash: user.passwordHash };
      }),
    );
    sessionStore.set(next);
    return { ok: true };
  },
};

/* ───────────── UI: cart drawer ───────────── */

const drawerStore = createStore<boolean>(null, false, Boolean);
export const useCartDrawer = drawerStore.use;
export const cartDrawer = {
  open: () => drawerStore.set(true),
  close: () => drawerStore.set(false),
};
