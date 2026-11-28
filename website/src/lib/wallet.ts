/**
 * "Add to Apple Wallet", behind one interface so the real thing can plug in
 * later without touching the UI (the same pattern as lib/auth).
 *
 * The site is front end only. A real Apple Wallet pass is a signed `.pkpass`
 * file, which needs a server holding the pass type certificate; that is the
 * backend's job. When it exists, write a `WalletService` whose `addPass` asks
 * the backend for the member's `.pkpass` (e.g. GET /api/wallet/pass) and hands
 * it to the browser, then export it as `walletService` below. Until then the
 * demo implementation only says the pass is coming soon. Nothing is sent.
 */

export type WalletMember = {
  name: string;
  /** stamps on the current card, and how many make a free coffee */
  stamps: number;
  target: number;
  /** the passport number shown on the pass, e.g. LB-2711-0423 */
  number: string;
};

export type WalletResult = { ok: true } | { ok: false; message: string };

export interface WalletService {
  /** "demo" marks the browser-only stand-in */
  readonly kind: "demo" | "remote";
  addPass(member: WalletMember): Promise<WalletResult>;
}

export const demoWalletService: WalletService = {
  kind: "demo",
  addPass: async () => ({ ok: false, message: "Apple Wallet pass coming soon." }),
};

/** The service the site uses. */
export const walletService: WalletService = demoWalletService;
