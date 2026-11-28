"use client";

import { type PointerEvent as ReactPointerEvent, type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { STAMPS_FOR_REWARD, alignStampLog, canRedeem, passportNumber, stampsRemaining } from "@/lib/passport";
import { passportRules } from "@/lib/content";
import Link from "next/link";
import { passportActions, stampFallback, useAccount, usePassport, usePassportHolder, useStampLog } from "@/lib/store";
import { live } from "@/lib/api";
import { InkDefs, PassportCover, PassportIdentity, StampPage } from "@/components/PassportParts";
import { IconArrowRight, IconChevronLeft, IconChevronRight } from "@/components/Icons";
import { WalletButton } from "@/components/WalletButton";

type Side = "L" | "R";
/** -1 = closed cover, 0 = identity + entry requirements, 1 = stamp pages 1-2, 2 = stamp pages 3-4 */
type View = { s: number; side: Side };

const noSubscription = () => () => {};
const media = (query: string) => ({
  subscribe: (listener: () => void) => {
    const list = window.matchMedia(query);
    list.addEventListener("change", listener);
    return () => list.removeEventListener("change", listener);
  },
  get: () => window.matchMedia(query).matches,
});
const wide = media("(min-width: 768px)");
const reducedMotion = media("(prefers-reduced-motion: reduce)");

/** Phones show one page at a time, in this order. */
const PAGES: View[] = [
  { s: -1, side: "R" },
  { s: 0, side: "L" },
  { s: 0, side: "R" },
  { s: 1, side: "L" },
  { s: 1, side: "R" },
  { s: 2, side: "L" },
  { s: 2, side: "R" },
];
/** The page stamp number n (1-8) lands on: two stamps a page, four pages. */
const pageOfStamp = (n: number): View => {
  const page = Math.ceil(n / 2);
  return { s: page <= 2 ? 1 : 2, side: page % 2 === 1 ? "L" : "R" };
};
const todayIso = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

/**
 * The Le Bon Passport as a real booklet: a navy cover that opens in 3D, an
 * identity page, the rules as entry requirements, and four stamp pages that
 * turn as they fill. Eight stamps slide out a boarding pass for the free
 * coffee; redeeming tears its stub and starts a fresh passport. The rules are
 * lib/passport's; everything is saved in this browser only.
 */
export function PassportBook() {
  const passport = usePassport();
  const log = useStampLog();
  const account = useAccount();
  const storedHolder = usePassportHolder();
  const hydrated = useSyncExternalStore(noSubscription, () => true, () => false);
  const isWide = useSyncExternalStore(wide.subscribe, wide.get, () => true);
  const reduced = useSyncExternalStore(reducedMotion.subscribe, reducedMotion.get, () => false);

  const [opened, setOpened] = useState(false);
  const [view, setView] = useState<View>({ s: 0, side: "L" });
  const [just, setJust] = useState(0);
  const [busy, setBusy] = useState(false);
  const [tearing, setTearing] = useState(false);
  const [enjoy, setEnjoy] = useState(false);
  const busyRef = useRef(false);
  const timers = useRef<number[]>([]);
  const swipe = useRef<number | null>(null);

  const ready = canRedeem(passport, STAMPS_FOR_REWARD);
  const remaining = stampsRemaining(passport, STAMPS_FOR_REWARD);
  const isOpen = opened || reduced; // reduced motion: the passport is simply open
  const s = isOpen ? view.s : -1;
  const side: Side = isOpen ? view.side : "R";
  // live: the Passport belongs to the signed-in member, so it carries their name
  const holder = (live ? account?.name : storedHolder || account?.name) || "";
  const issued = hydrated ? todayIso() : "";
  const entries = alignStampLog(log, passport.stamps, stampFallback);

  useEffect(() => () => timers.current.forEach((id) => window.clearTimeout(id)), []);
  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  };

  // desktop: the cover opens as soon as the page is scrolled
  useEffect(() => {
    if (opened || reduced || !isWide) return;
    const onScroll = () => {
      if (window.scrollY > 40) setOpened(true);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [opened, reduced, isWide]);

  const go = (next: View) => {
    if (next.s < 0) setOpened(false);
    else {
      setOpened(true);
      setView(next);
    }
  };
  const step = (direction: 1 | -1) => {
    if (isWide) {
      const next = Math.max(reduced ? 0 : -1, Math.min(2, s + direction));
      go({ s: next, side: "L" });
    } else {
      const at = PAGES.findIndex((page) => page.s === s && page.side === side);
      go(PAGES[Math.max(reduced ? 1 : 0, Math.min(PAGES.length - 1, at + direction))]);
    }
  };
  const atStart = isWide ? s <= (reduced ? 0 : -1) : s === -1 || (reduced && s === 0 && side === "L");
  const atEnd = s === 2 && (isWide || side === "R");

  /** One purchase = one stamp. A second click while the stamp is landing does nothing. */
  const addPurchase = () => {
    if (busyRef.current || ready) return;
    busyRef.current = true;
    setBusy(true);
    setEnjoy(false);
    const n = passport.stamps + 1;
    const target = pageOfStamp(n);
    const turning = !isOpen || s !== target.s || (!isWide && side !== target.side);
    go(target);
    const wait = reduced ? 0 : turning ? 950 : 0;
    later(() => {
      passportActions.stamp(stampFallback(n - 1).item);
      setJust(n);
    }, wait);
    later(
      () => {
        busyRef.current = false;
        setBusy(false);
        setJust(0);
        // a full page turns to the next one
        if (n < STAMPS_FOR_REWARD && (isWide ? n === 4 : n % 2 === 0)) go(pageOfStamp(n + 1));
      },
      wait + (reduced ? 0 : 1000),
    );
  };

  const redeemTicket = () => {
    if (!ready || tearing) return;
    setTearing(true);
    later(
      () => {
        void passportActions.redeem().then((result) => {
          setTearing(false);
          if (!result.ok) return;
          setEnjoy(true);
          go({ s: 1, side: "L" }); // the pages flip back to a fresh passport
        });
      },
      reduced ? 0 : 900,
    );
  };

  const demo = (action: () => void, next?: View) => {
    if (busyRef.current) return;
    action();
    setEnjoy(false);
    if (next) go(next);
  };

  const onPointerDown = (event: ReactPointerEvent) => {
    swipe.current = event.pointerType === "mouse" ? null : event.clientX;
  };
  const onPointerUp = (event: ReactPointerEvent) => {
    if (swipe.current === null) return;
    const dx = event.clientX - swipe.current;
    swipe.current = null;
    if (Math.abs(dx) > 44) step(dx < 0 ? 1 : -1);
  };

  const shown = (face: View) => s === face.s && (isWide || side === face.side);
  const face = (at: View, className: string, children: ReactNode, label: string) => (
    <div className={`pface ${className}`} inert={!shown(at)} aria-label={label} role="group" data-face={`${at.s}${at.side}`} data-shown={shown(at) || undefined}>
      {children}
    </div>
  );

  const stampPage = (page: number) => <StampPage page={page} entries={entries} just={just} book={passport.redeemed} />;

  const leaf = (index: number, front: ReactNode, back: ReactNode) => {
    const flipped = s >= index;
    return (
      <div className="pleaf" data-flipped={flipped || undefined} style={{ zIndex: flipped ? index + 1 : 10 - index }}>
        <div className="pleaf-front">{front}</div>
        <div className="pleaf-back">{back}</div>
      </div>
    );
  };

  return (
    <div className="pwrap" data-testid="passport-card">
      {/* uneven ink for the stamps, leather grain and paper for the booklet */}
      <InkDefs />

      <p className="pstatus" aria-live="polite" data-testid="passport-status">
        {ready ? `Your ${passportRules.reward} is ready.` : remaining === 1 ? "1 stamp to go." : `${remaining} stamps to go.`}
      </p>

      <div className="pstage" data-open={isOpen || undefined} data-side={side} data-testid="passport-book" onPointerDown={onPointerDown} onPointerUp={onPointerUp}>
        <div
          className="pbook"
          aria-label={`${passport.stamps} of ${STAMPS_FOR_REWARD} stamps collected`}
          data-testid="stamps"
          data-stamps={passport.stamps}
          data-spread={s}
          role="group"
        >
          {/* the last stamp page lies under everything on the right */}
          <div className="pbase">{face({ s: 2, side: "R" }, "pface--paper", stampPage(4), "Stamp page 4")}</div>

          <div className="pleaf-wrap">
            {leaf(
              2,
              face({ s: 1, side: "R" }, "pface--paper", stampPage(2), "Stamp page 2"),
              face({ s: 2, side: "L" }, "pface--paper pface--left", stampPage(3), "Stamp page 3"),
            )}
          </div>
          <div className="pleaf-wrap">
            {leaf(
              1,
              face(
                { s: 0, side: "R" },
                "pface--paper",
                <div className="ppage ppage--rules">
                  <p className="ppage-head">
                    <span>Entry requirements</span>
                    <span>Proposed</span>
                  </p>
                  <ol className="prules">
                    <li>
                      <b>One purchase = one stamp.</b> Any order, from a flat white to the Bon Breakfast.
                    </li>
                    <li>
                      <b>
                        {passportRules.stampsForReward} stamps = one {passportRules.reward}.
                      </b>{" "}
                      Fill the four stamp pages.
                    </li>
                    <li>
                      <b>Redeeming resets the passport to zero.</b> A fresh one is ready straight away.
                    </li>
                    <li>
                      <b>A full passport stays full</b> until it is redeemed: extra purchases don&rsquo;t spill over.
                    </li>
                  </ol>
                  <p className="ppage-foot">Proposed programme · terms to be confirmed</p>
                </div>,
                "Entry requirements",
              ),
              face({ s: 1, side: "L" }, "pface--paper pface--left", stampPage(1), "Stamp page 1"),
            )}
          </div>
          <div className="pleaf-wrap">
            {leaf(
              0,
              face(
                { s: -1, side: "R" },
                "pface--cover",
                <PassportCover />,
                "Passport cover",
              ),
              face(
                { s: 0, side: "L" },
                "pface--paper pface--left pface--identity",
                <PassportIdentity
                  holder={holder}
                  issued={issued}
                  holderField={
                    <input
                      id="passport-holder"
                      className="pid-input"
                      value={holder}
                      onChange={(event) => passportActions.setHolder(event.target.value)}
                      placeholder="Your name"
                      autoComplete="name"
                      maxLength={40}
                      readOnly={live}
                      title={live ? "Your name comes from your account" : undefined}
                      data-testid="holder-input"
                    />
                  }
                />,
                "Identity page",
              ),
            )}
          </div>
        </div>

        {!isOpen && (
          <button type="button" className="pill pill-ink popen" onClick={() => setOpened(true)} data-testid="open-passport">
            Open your passport
          </button>
        )}
      </div>

      <div className="pnav">
        <button type="button" className="round-btn" onClick={() => step(-1)} disabled={atStart} aria-label="Previous page" data-testid="page-prev">
          <IconChevronLeft size={18} />
        </button>
        <p className="pnav-label" aria-live="polite" data-testid="page-label">
          {s === -1 ? "Cover" : s === 0 ? (isWide ? "Identity" : side === "L" ? "Identity" : "Entry requirements") : isWide ? `Stamp pages ${s * 2 - 1}–${s * 2}` : `Stamp page ${s * 2 - (side === "L" ? 1 : 0)}`}
        </p>
        <button type="button" className="round-btn" onClick={() => step(1)} disabled={atEnd} aria-label="Next page" data-testid="page-next">
          <IconChevronRight size={18} />
        </button>
      </div>

      {/* 8 / 8: the boarding pass for the free coffee */}
      {(ready || tearing) && (
        <div className="pticket" data-torn={tearing || undefined} data-testid="ticket">
          <div className="pticket-main">
            <p className="pticket-kicker">Boarding pass · Le Bon Passport</p>
            <p className="pticket-title">Free coffee</p>
            <p className="pticket-route">
              Your stamps <IconArrowRight size={14} /> Your table
            </p>
            <dl className="pticket-meta">
              <div>
                <dt>Passenger</dt>
                <dd>{holder || "Passport holder"}</dd>
              </div>
              <div>
                <dt>Gate</dt>
                <dd>Counter</dd>
              </div>
              <div>
                <dt>Seat</dt>
                <dd>Any</dd>
              </div>
            </dl>
          </div>
          <div className="pticket-stub">
            <span className="pticket-barcode" aria-hidden="true" />
            <button type="button" className="pill pill-ink" onClick={redeemTicket} disabled={tearing} data-testid="redeem">
              Redeem
            </button>
          </div>
        </div>
      )}
      {enjoy && passport.stamps === 0 && (
        <p className="penjoy" role="status" data-testid="redeem-message">
          Enjoy. A fresh passport is ready.
        </p>
      )}

      {/* the pass for the phone: Apple Wallet (UI only; the backend will issue the .pkpass) */}
      <div className="pwallet" data-testid="passport-wallet">
        <WalletButton member={{ name: holder, stamps: passport.stamps, target: STAMPS_FOR_REWARD, number: issued ? passportNumber(holder, issued) : "LB-0000-0000" }} />
        <p className="pwallet-line">Keep your stamps on your phone.</p>
      </div>

      {live ? (
        <p className="pg-quiet ptools-note" data-testid="passport-live-note">
          {account ? (
            <>
              Every pickup order adds a stamp. <span data-testid="redeemed-count">Free coffees redeemed: {passport.redeemed}</span>
            </>
          ) : (
            <>
              <Link href="/login/?next=/passport/" className="underline underline-offset-4">
                Sign in
              </Link>{" "}
              to see your stamps, or{" "}
              <Link href="/signup/" className="underline underline-offset-4">
                join
              </Link>{" "}
              and get your first one on us.
            </>
          )}
        </p>
      ) : (
        <>
      {/* demo tools */}
      <div className="ptools">
        <button type="button" className="pill pill-ink" onClick={addPurchase} disabled={ready || busy} data-testid="add-stamp">
          Add a purchase
        </button>
        <button type="button" className="pill pill-ghost" onClick={() => demo(passportActions.undo)} disabled={passport.stamps === 0 || busy} data-testid="undo-stamp">
          Undo
        </button>
        <button type="button" className="pill pill-ghost" onClick={() => demo(passportActions.reset, { s: 1, side: "L" })} disabled={busy} data-testid="reset-passport">
          Reset
        </button>
        <button type="button" className="pill pill-ghost" onClick={() => demo(() => passportActions.load(7), { s: 2, side: "R" })} disabled={busy} data-testid="load-seven">
          Load 7/8
        </button>
      </div>
      <p className="pg-quiet ptools-note">
        Demo tools: stamps are saved in this browser only. <span data-testid="redeemed-count">Free coffees redeemed: {passport.redeemed}</span>
      </p>
        </>
      )}
    </div>
  );
}
