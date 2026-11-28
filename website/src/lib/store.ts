"use client";

/**
 * Browser-only demo state. Everything lives in localStorage on the visitor's
 * own device: there is no backend, no account server and no payment.
 */
import { useSyncExternalStore } from "react";
import { type Cart, addItem, removeItem, sanitizeCart, setQty } from "@/lib/cart";
import { type Passport, type StampEntry, addStamp, emptyPassport, redeem, alignStampLog, removeStamp, sanitizePassport } from "@/lib/passport";
import type { Booking } from "@/lib/booking";
import { menuItem, menuItems, passportRules } from "@/lib/content";

type Listener = () => void;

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

/* ───────────── cart ───────────── */

const EMPTY_CART: Cart = [];
const cartStore = createStore<Cart>("lebon.cart.v1", EMPTY_CART, (value) =>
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
const passportStore = createStore<Passport>("lebon.passport.v1", emptyPassport, (value) =>
  sanitizePassport(value, target),
);

// what each stamp says (the item and the day): decoration only, the count above is the truth
const EMPTY_LOG: StampEntry[] = [];
const stampLogStore = createStore<StampEntry[]>("lebon.passport.stamps.v1", EMPTY_LOG, (value) =>
  Array.isArray(value)
    ? value
        .filter((entry): entry is StampEntry => typeof entry === "object" && entry !== null && typeof (entry as StampEntry).item === "string" && typeof (entry as StampEntry).date === "string")
        .slice(0, target)
    : EMPTY_LOG,
);
const holderStore = createStore<string>("lebon.passport.holder.v1", "", (value) => (typeof value === "string" ? value.slice(0, 40) : ""));

const todayIso = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

/** Real menu items for stamps that have no purchase behind them (the demo button, older stamps). */
const STAMP_ITEMS = ["Flat White", "Iced Latte", "Chilli Eggs", "Cappuccino", "Smashed Avocado", "Iced Matcha", "Berry Bliss", "Falafel Feast"].filter((name) =>
  menuItems.some((item) => item.name === name),
);
export const stampFallback = (index: number): StampEntry => ({ item: STAMP_ITEMS[index % STAMP_ITEMS.length] ?? "Coffee", date: todayIso() });

export const usePassport = passportStore.use;
export const useStampLog = stampLogStore.use;
export const usePassportHolder = holderStore.use;
export const passportActions = {
  /** One purchase = one stamp. `item` is what the stamp will say. */
  stamp: (item?: string) => {
    const before = passportStore.get();
    const after = addStamp(before, target);
    if (after === before) return;
    passportStore.set(after);
    const log = alignStampLog(stampLogStore.get(), after.stamps - 1, stampFallback);
    stampLogStore.set([...log, item ? { item, date: todayIso() } : stampFallback(after.stamps - 1)]);
  },
  redeem: () => {
    const before = passportStore.get();
    const after = redeem(before, target);
    if (after === before) return;
    passportStore.set(after);
    stampLogStore.set(EMPTY_LOG);
  },
  /** demo tools */
  undo: () => {
    const after = removeStamp(passportStore.get());
    passportStore.set(after);
    stampLogStore.set(stampLogStore.get().slice(0, after.stamps));
  },
  load: (stamps: number) => {
    passportStore.set((passport) => ({ ...passport, stamps: Math.max(0, Math.min(target, Math.floor(stamps))) }));
    stampLogStore.set(EMPTY_LOG);
  },
  reset: () => {
    passportStore.set(emptyPassport);
    stampLogStore.set(EMPTY_LOG);
  },
  setHolder: (name: string) => holderStore.set(name.slice(0, 40)),
};

/* ───────────── bookings ───────────── */

export type SavedBooking = Booking & { reference: string; createdAt: string };

const EMPTY_BOOKINGS: SavedBooking[] = [];
const bookingStore = createStore<SavedBooking[]>("lebon.bookings.v1", EMPTY_BOOKINGS, (value) =>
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

/* ───────────── function & catering enquiries (quote requests) ───────────── */

/** A quote request: nothing is confirmed, the café calls back with a quote. */
export type SavedEnquiry = {
  kind: "function" | "catering";
  reference: string;
  createdAt: string;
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
const enquiryStore = createStore<SavedEnquiry[]>("lebon.enquiries.v1", EMPTY_ENQUIRIES, (value) =>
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

/* ───────────── demo account ───────────── */

/** The signed-in person. phone and birthday are optional profile details; `since` is the day the
 *  demo account was made (YYYY-MM-DD), for "Member since" on the /login ticket. */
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

const sessionStore = createStore<Account | null>("lebon.session.v1", null, (value) => {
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

type Result = { ok: true } | { ok: false; error: string };
const publicPart = (user: StoredUser): Account => cleanAccount({ name: user.name, email: user.email, phone: user.phone, birthday: user.birthday, since: user.since });

export const accountActions = {
  async signUp(name: string, email: string, password: string): Promise<Result> {
    const key = email.trim().toLowerCase();
    if (usersStore.get().some((user) => user.email === key)) {
      return { ok: false, error: "There's already a demo account with that email on this device. Try signing in." };
    }
    const passwordHash = await digest(key, password);
    const since = todayIso();
    usersStore.set((users) => [...users, { name: name.trim(), email: key, passwordHash, since }]);
    sessionStore.set({ name: name.trim(), email: key, since });
    return { ok: true };
  },
  async logIn(email: string, password: string): Promise<Result> {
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
  logOut: () => sessionStore.set(null),
  /** Profile edits: name, email, phone, birthday. The email stays unique on this device. */
  updateProfile(patch: Partial<Account>): Result {
    const current = sessionStore.get();
    if (!current) return { ok: false, error: "Please sign in first." };
    const next = cleanAccount({ ...current, ...patch, email: (patch.email ?? current.email).trim().toLowerCase() });
    if (next.name.trim().length < 2) return { ok: false, error: "Please tell us your name." };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(next.email)) return { ok: false, error: "Enter a valid email address." };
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
