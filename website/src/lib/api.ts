/**
 * The Django backend (../backend). It is used only when NEXT_PUBLIC_API_BASE_URL is set at build
 * time; without it (or with NEXT_PUBLIC_DEMO=1, which `npm run build:demo` sets for the e2e
 * tests) the site runs as the browser-only demo: lib/store keeps everything in localStorage.
 */

const demo = process.env.NEXT_PUBLIC_DEMO === "1";
export const API_BASE = demo ? "" : (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").replace(/\/+$/, "");

/** true when the site talks to the backend (accounts, bookings, orders and the Passport are real) */
export const live = API_BASE !== "";

export type ApiErrors = Record<string, string>;
export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; error: string; errors: ApiErrors };

const TOKEN_KEY = "lebon.token.v1";

export const tokenStore = {
  get: (): string | null => {
    if (typeof window === "undefined") return null;
    try {
      return window.localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set: (token: string | null) => {
    try {
      if (token) window.localStorage.setItem(TOKEN_KEY, token);
      else window.localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* storage blocked: the session lasts until the tab closes */
    }
  },
};

/**
 * One JSON call. Never throws: a network failure or a sleeping server (Render's free plan
 * takes up to a minute to wake) comes back as { ok: false } with a sentence to show.
 */
export async function api<T>(path: string, options: { method?: string; body?: unknown; timeoutMs?: number } = {}): Promise<ApiResult<T>> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 70_000);
  try {
    const response = await fetch(`${API_BASE}${path}`, {
      method: options.method ?? (options.body === undefined ? "GET" : "POST"),
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      // always the server's current answer (prices, stamps), never a cached copy
      cache: "no-store",
      signal: controller.signal,
    });
    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (response.ok) return { ok: true, data: data as T };
    return {
      ok: false,
      status: response.status,
      error: typeof data.error === "string" ? data.error : "Something went wrong. Please try again.",
      errors: (data.errors && typeof data.errors === "object" ? data.errors : {}) as ApiErrors,
    };
  } catch {
    return {
      ok: false,
      status: 0,
      error: "We couldn't reach Le Bon just now. Check your connection and try again in a moment.",
      errors: {},
    };
  } finally {
    clearTimeout(timer);
  }
}

/** Wake the backend early (free hosting sleeps when idle), so the first real call is quick. */
export function wakeBackend() {
  if (live) void fetch(`${API_BASE}/health/`).catch(() => undefined);
}
