"use client";

/**
 * Auth behind one interface, so a real backend can plug in later without
 * touching the UI. Today the only implementation is `localDemoAuth`: accounts
 * live in this browser's localStorage (lib/store), passwords are stored as a
 * salted digest, and nothing is sent anywhere.
 *
 * To use a real service, write another AuthProvider (same shape) and export it
 * as `auth` below. Components only ever import `auth` / `useSession`.
 */
import { type Account, accountActions, useAccount } from "@/lib/store";

export type { Account };
export type AuthResult = { ok: true } | { ok: false; error: string };

export interface AuthProvider {
  /** a short label for the UI ("demo" marks browser-only accounts) */
  readonly kind: "demo" | "remote";
  /** React hook: the signed-in account, or null */
  useSession(): Account | null;
  signIn(email: string, password: string): Promise<AuthResult>;
  signUp(name: string, email: string, password: string): Promise<AuthResult>;
  signOut(): Promise<void>;
  updateProfile(patch: Partial<Account>): Promise<AuthResult>;
}

export const localDemoAuth: AuthProvider = {
  kind: "demo",
  useSession: useAccount,
  signIn: (email, password) => accountActions.logIn(email, password),
  signUp: (name, email, password) => accountActions.signUp(name, email, password),
  signOut: async () => accountActions.logOut(),
  updateProfile: async (patch) => accountActions.updateProfile(patch),
};

/** The provider the site uses. */
export const auth: AuthProvider = localDemoAuth;
export const useSession = () => auth.useSession();

/** "Rima Haddad" → "RH"; one name → its first letter. */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? "";
