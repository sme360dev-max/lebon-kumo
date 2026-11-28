"use client";

/**
 * Auth behind one interface. In demo mode accounts live in this browser's localStorage
 * (lib/store), passwords are stored as a salted digest and nothing is sent anywhere. In live mode
 * (NEXT_PUBLIC_API_BASE_URL set, lib/api) the same calls go to the Django backend, which issues a
 * bearer token. Components only ever import `auth` / `useSession`.
 */
import { type Account, accountActions, useAccount } from "@/lib/store";
import { live } from "@/lib/api";

export type { Account };
export type AuthResult = { ok: true } | { ok: false; error: string };

export interface AuthProvider {
  /** a short label for the UI ("demo" marks browser-only accounts) */
  readonly kind: "demo" | "remote";
  /** React hook: the signed-in account, or null */
  useSession(): Account | null;
  signIn(email: string, password: string): Promise<AuthResult>;
  signUp(name: string, email: string, password: string, birthday?: string): Promise<AuthResult>;
  signOut(): Promise<void>;
  updateProfile(patch: Partial<Account>): Promise<AuthResult>;
}

/** The provider the site uses: the same store calls, which reach the backend when the site is live. */
export const auth: AuthProvider = {
  kind: live ? "remote" : "demo",
  useSession: useAccount,
  signIn: (email, password) => accountActions.logIn(email, password),
  signUp: (name, email, password, birthday) => accountActions.signUp(name, email, password, birthday),
  signOut: () => accountActions.logOut(),
  updateProfile: (patch) => accountActions.updateProfile(patch),
};
export const useSession = () => auth.useSession();

/** "Rima Haddad" → "RH"; one name → its first letter. */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? "";
