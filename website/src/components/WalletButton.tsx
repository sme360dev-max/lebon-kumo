"use client";

import { useEffect, useId, useRef, useState } from "react";
import { type WalletMember, walletService } from "@/lib/wallet";
import { Seal } from "@/components/Seal";
import { IconClose } from "@/components/Icons";

/**
 * "Add to Apple Wallet": the badge, a bottom sheet with a Wallet-style preview
 * of the member's pass, and an Add button that calls walletService.addPass().
 * Today that is the demo service (lib/wallet.ts): it answers "Apple Wallet pass
 * coming soon." and the sheet shows that as a toast. The backend will issue
 * the real `.pkpass` later.
 *
 * The badge: Apple's official "Add to Apple Wallet" artwork comes with Apple's
 * badge licence, which has to be accepted by the business. Until it is, this is
 * a stand-in with the badge's exact proportions (110.7 x 35 pt, black, rounded)
 * and clear space, and no Apple logo or Wallet icon: drop the official SVG into
 * public/brand/add-to-apple-wallet.svg and set OFFICIAL_BADGE to true.
 *
 * Keyboard and screen readers: the badge is a real button; the sheet is a
 * modal dialog (focus moves in, Tab stays inside, Esc closes, focus returns);
 * the toast is a polite live region.
 */
const OFFICIAL_BADGE = false;

export function WalletButton({ member }: { member: WalletMember }) {
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);
  const titleId = useId();
  const badgeRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    if (!open) return;
    const sheet = sheetRef.current;
    const badge = badgeRef.current;
    sheet?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
      if (event.key !== "Tab" || !sheet) return;
      const focusables = Array.from(sheet.querySelectorAll<HTMLElement>("button:not([disabled]), [href]"));
      const first = focusables[0];
      const last = focusables.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = "";
      badge?.focus();
    };
  }, [open]);

  const add = async () => {
    setBusy(true);
    const result = await walletService.addPass(member);
    setBusy(false);
    setToast(result.ok ? "Added to Apple Wallet." : result.message);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(""), 3600);
  };

  return (
    <>
      <button ref={badgeRef} type="button" className="wallet-badge" onClick={() => setOpen(true)} aria-haspopup="dialog" data-testid="wallet-badge">
        {OFFICIAL_BADGE ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src="/brand/add-to-apple-wallet.svg" alt="Add to Apple Wallet" width={111} height={35} />
        ) : (
          <>
            <svg className="wallet-badge-glyph" viewBox="0 0 24 24" aria-hidden="true">
              <rect x="3" y="5" width="18" height="14" rx="3" fill="none" stroke="currentColor" strokeWidth="1.5" />
              <path d="M3 9.5h18M3 13h18" stroke="currentColor" strokeWidth="1.5" />
            </svg>
            <span className="wallet-badge-text">
              <span className="wallet-badge-small">Add to</span>
              <span className="wallet-badge-big">Apple Wallet</span>
            </span>
          </>
        )}
      </button>

      {open && (
        <div className="wsheet" data-testid="wallet-sheet">
          <button type="button" className="wsheet-scrim" aria-label="Close" tabIndex={-1} onClick={() => setOpen(false)} />
          <div ref={sheetRef} className="wsheet-panel" role="dialog" aria-modal="true" aria-labelledby={titleId}>
            <div className="wsheet-head">
              <h2 id={titleId} className="wsheet-title">
                Your Le Bon pass
              </h2>
              <button type="button" className="wsheet-close" onClick={() => setOpen(false)} aria-label="Close" data-testid="wallet-close">
                <IconClose size={18} />
              </button>
            </div>

            {/* a Wallet-style pass, for preview */}
            <div className="wpass" role="img" aria-label={`Le Bon pass for ${member.name || "Passport holder"}: ${member.stamps} of ${member.target} stamps`} data-testid="wallet-pass">
              <div className="wpass-strip">
                <span className="mark mark-logo wpass-logo" />
                <span className="wpass-strip-right">
                  <span className="wpass-k">Stamps</span>
                  <span className="wpass-v" data-testid="wallet-stamps">
                    {member.stamps}/{member.target}
                  </span>
                </span>
              </div>
              <div className="wpass-dots" aria-hidden="true">
                {Array.from({ length: member.target }, (_, i) => (
                  <span key={i} data-on={i < member.stamps || undefined} />
                ))}
              </div>
              <div className="wpass-fields">
                <span>
                  <span className="wpass-k">Member</span>
                  <span className="wpass-v">{member.name || "Passport holder"}</span>
                </span>
                {/* the member's seal (from their name only) */}
                {member.name && (
                  <span className="wpass-seal">
                    <Seal name={member.name} />
                  </span>
                )}
                <span>
                  <span className="wpass-k">Passport</span>
                  <span className="wpass-v">{member.number}</span>
                </span>
              </div>
              <div className="wpass-code">
                <QrMark seed={`${member.name}|${member.number}`} />
                <span className="wpass-code-num">{member.number}</span>
              </div>
            </div>

            <button type="button" className="pill pill-ink wsheet-add" onClick={add} disabled={busy} data-autofocus data-testid="wallet-add">
              Add
            </button>
            <p className="wsheet-note">Demo: the real pass will come from Le Bon&rsquo;s server.</p>
          </div>
          <p className="wsheet-toast" role="status" aria-live="polite" data-show={Boolean(toast) || undefined} data-testid="wallet-toast">
            {toast}
          </p>
        </div>
      )}
    </>
  );
}

/**
 * A QR-style mark for the preview: the three finder squares and a stable
 * pattern from the member's details. It is a picture of where the pass's code
 * will be, not a scannable code (the real one comes with the .pkpass).
 */
function QrMark({ seed }: { seed: string }) {
  const N = 25;
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const bits: boolean[] = [];
  for (let i = 0; i < N * N; i++) {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    bits.push((h >>> 0) % 100 < 46);
  }
  const finder = (x: number, y: number) => x < 8 && y < 8;
  const inFinder = (x: number, y: number) => finder(x, y) || finder(N - 1 - x, y) || finder(x, N - 1 - y);
  const cells: string[] = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!inFinder(x, y) && bits[y * N + x]) cells.push(`M${x} ${y}h1v1h-1z`);
  const eye = (x: number, y: number) => `M${x} ${y}h7v7h-7zM${x + 1} ${y + 1}v5h5v-5zM${x + 2} ${y + 2}h3v3h-3z`;
  return (
    <svg className="wpass-qr" viewBox={`-2 -2 ${N + 4} ${N + 4}`} aria-hidden="true">
      <rect x="-2" y="-2" width={N + 4} height={N + 4} fill="#fff" />
      <path d={cells.join("")} fill="#14273a" />
      <path d={`${eye(0, 0)}${eye(N - 7, 0)}${eye(0, N - 7)}`} fill="#14273a" fillRule="evenodd" />
    </svg>
  );
}
