"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, type ReactNode, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { auth, firstName, useSession } from "@/lib/auth";
import { WalletButton } from "@/components/WalletButton";
import { GuestBook, type GuestDoodles, type GuestLine, Padlock, type PenTarget, Writing } from "@/components/GuestBook";
import { STAMPS_FOR_REWARD, passportNumber } from "@/lib/passport";
import { passportActions, usePassport } from "@/lib/store";
import { live as liveSite } from "@/lib/api";

type Mode = "login" | "signup";
type Field = "name" | "email" | "password" | "birthday";
type Errors = Partial<Record<Field | "form", string>>;
type Phase = "idle" | "signin" | "signup";
type Live = "name" | "email" | "password" | null;
/** what a sequence adds to the right page: marks on a field, a handwritten note, a doodle */
type Ink = { scribble?: Field; underline?: boolean; note?: { key: string; text: string }; cup?: boolean; pen?: PenTarget };
/** create account: the fresh page's own writing */
type Signature = { lines: GuestLine[]; doodles: GuestDoodles; pen: PenTarget };

const noSubscription = () => () => {};
const reducedMotion = {
  subscribe: (listener: () => void) => {
    const list = window.matchMedia("(prefers-reduced-motion: reduce)");
    list.addEventListener("change", listener);
    return () => list.removeEventListener("change", listener);
  },
  get: () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
};
/** where to go after signing in: a same-site ?next= path, else the passport */
const nextTarget = () => {
  const next = new URLSearchParams(window.location.search).get("next") ?? "";
  return /^\/(?!\/)/.test(next) ? next : "/passport/";
};
/** bring the guest book into view for the sequence, if it has scrolled away */
const reveal = (reduced: boolean) => {
  const stage = document.querySelector(".gb-stage");
  if (!stage) return;
  const box = stage.getBoundingClientRect();
  if (box.top < 0) window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
};
const todayIso = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};
/** "28 November 2026" */
const longDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric" });
};
/** one handwritten character every this many ms, for scripted lines */
const HAND_MS = 60;
/** a scribble-out across a field (drawn at its own proportions: a line about 360 wide, 32 high) */
const SCRIBBLE = "M0 28 L24 4 L48 28 L72 4 L96 28 L120 4 L144 28 L168 4 L192 28 L216 4 L240 28 L264 4 L288 28 L312 4 L336 28 L360 4";

/** a handwritten line in the flow of the page, glyph by glyph */
function Note({ id, text, still }: { id: string; text: string; still?: boolean }) {
  return (
    <p className="gb-note" data-line={id} data-testid={`gb-note-${id}`}>
      <span className="gb-text">
        {[...text].map((ch, i) => (
          <span key={i} className="gb-g" data-still={still || undefined}>
            {ch}
          </span>
        ))}
      </span>
    </p>
  );
}

/**
 * Sign in / Create account: "Le Bon Guest Book". The sign-in lives inside the notebook (GuestBook): the
 * left page carries the title, the heading and the two tabs (paper bookmarks); the right page the fields
 * (ruled lines, the text in the handwriting font) and an ink-stamp button. Phones show one page at a time.
 *  - The fields are real inputs (labels, keyboard and password managers work as ever); the pen follows the
 *    end of what is typed. A password shows as handwritten dots, and a padlock is doodled in the margin.
 *  - Sign in (2.4s, a tap skips): the email is underlined, "Welcome back" and a tiny cup are written, the
 *    page turns, then /passport (or a same-site ?next=). A wrong try: the line is scribbled out and "try
 *    again" written under the fields, with the plain error message; the fields keep their values.
 *  - Create account (about 3s, a tap skips): a fresh page: the name, "Member since {date}", a flourish and
 *    the member's Le Bon Seal (lib/seal.ts) drawn in ink; then the wallet step. The first stamp is
 *    recorded in the store (/passport shows 1 / 8).
 * Plain timers and CSS. Reduced motion: the book is open, the text appears at once, no pen travel. All
 * auth goes through lib/auth.
 */
export function AuthForm({ mode: initialMode }: { mode: Mode }) {
  const uid = useId();
  const router = useRouter();
  const session = useSession();
  const passport = usePassport();
  const reduced = useSyncExternalStore(reducedMotion.subscribe, reducedMotion.get, () => false);
  const hydrated = useSyncExternalStore(noSubscription, () => true, () => false);
  const [mode, setMode] = useState<Mode>(initialMode);
  const [values, setValues] = useState({ name: "", email: "", password: "", birthday: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(0);
  const [phase, setPhase] = useState<Phase>("idle");
  const [welcome, setWelcome] = useState(false);
  const [live, setLive] = useState<Live>(null);
  const [ink, setInk] = useState<Ink>({});
  const [signature, setSignature] = useState<Signature | null>(null);
  const [turn, setTurn] = useState(0);
  // phones: the page on show (the title page, or the writing page)
  const [page, setPage] = useState<"left" | "right">("left");
  const timers = useRef<number[]>([]);
  const finish = useRef<() => void>(() => {});
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => () => timers.current.forEach((id) => window.clearTimeout(id)), []);
  const later = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));
  const stop = () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
  };

  const signup = mode === "signup";
  const toWriting = () => {
    setPage("right");
    // phones: the first field, once the leaf has turned
    window.setTimeout(() => formRef.current?.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true }), 420);
  };
  const switchMode = (next: Mode, turnTo = false) => {
    setMode(next);
    setErrors({});
    setInk({});
    stop();
    window.history.replaceState(null, "", next === "signup" ? "/signup/" : "/login/");
    if (turnTo) toWriting();
  };

  const validate = (): Errors => {
    const next: Errors = {};
    if (signup && values.name.trim().length < 2) next.name = "Please tell us your name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(values.email.trim())) next.email = "Enter a valid email address.";
    if (values.password.length < 8) next.password = "Use at least 8 characters.";
    return next;
  };

  const fail = (found: Errors) => {
    setErrors(found);
    setShake((n) => n + 1);
    // the line is scribbled out, and "try again" written under the fields
    const key: Field = signup ? "name" : "email";
    const scribble = values[key] ? key : undefined;
    const write = (n: number, pen: PenTarget) => setInk({ scribble, note: { key: "again", text: "try again".slice(0, n) }, pen });
    if (reduced) return write(9, null);
    write(0, scribble ? { doodle: "scribble" } : null);
    for (let n = 1; n <= 9; n++) later(260 + n * HAND_MS, () => write(n, { line: "again" }));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || phase !== "idle") return;
    stop();
    const found = validate();
    if (Object.keys(found).length > 0) return fail(found);
    setBusy(true);
    const result = signup ? await auth.signUp(values.name, values.email, values.password, values.birthday || undefined) : await auth.signIn(values.email, values.password);
    if (!result.ok) {
      setBusy(false);
      return fail({ form: result.error });
    }
    setErrors({});
    reveal(reduced);
    setLive(null);

    if (!signup) {
      const go = () => router.push(nextTarget());
      setPhase("signin");
      setBusy(false);
      const hello = (n: number) => ({ key: "hello", text: "Welcome back".slice(0, n) });
      finish.current = () => {
        stop();
        setInk({ underline: true, note: hello(12), cup: true });
        go();
      };
      if (reduced) {
        setInk({ underline: true, note: hello(12), cup: true });
        later(900, go);
        return;
      }
      // 0.00 the email is underlined · 0.35 "Welcome back", letter by letter · 1.15 a tiny cup
      // 1.65 the page turns · 2.40 on
      setInk({ underline: true, pen: { doodle: "underline" } });
      for (let n = 1; n <= 12; n++) later(350 + n * HAND_MS, () => setInk({ underline: true, note: hello(n), pen: { line: "hello" } }));
      later(1150, () => setInk({ underline: true, note: hello(12), cup: true, pen: { doodle: "cup" } }));
      later(1650, () => {
        setInk({ underline: true, note: hello(12), cup: true });
        setTurn((n) => n + 1);
      });
      later(2400, go);
      return;
    }

    // a new member: the first stamp is on us (/passport reads 1 / 8 from the store).
    // Live, the server has already given it (and this call does nothing).
    passportActions.stamp("Welcome");
    setPhase("signup");
    setBusy(false);
    setPage("right");
    const name = values.name.trim();
    const since = `Member since ${longDate(todayIso())}`;
    const nameLine = (n: number): GuestLine => ({ key: "member", text: name.slice(0, n), row: 0 });
    const sinceLine = (n: number): GuestLine => ({ key: "since", text: since.slice(0, n), row: 1, size: "small" });
    const signed: Signature = { lines: [nameLine(name.length), sinceLine(since.length)], doodles: { flourish: true, seal: name }, pen: null };
    const end = () => {
      setSignature(signed);
      setWelcome(true);
      setPage("left");
    };
    finish.current = () => {
      stop();
      end();
    };
    setTurn((n) => n + 1);
    if (reduced) {
      setSignature(signed);
      later(700, end);
      return;
    }
    // 0.00 a fresh page · 0.75 the name · "Member since …" · a flourish · the seal, in ink · the wallet step
    setSignature({ lines: [], doodles: {}, pen: null });
    let t = 750;
    for (let n = 1; n <= name.length; n++) later(t + n * HAND_MS, () => setSignature({ lines: [nameLine(n)], doodles: {}, pen: { line: "member" } }));
    t += name.length * HAND_MS + 150;
    const step = Math.max(18, Math.round(700 / since.length));
    for (let n = 1; n <= since.length; n++) later(t + n * step, () => setSignature({ lines: [nameLine(name.length), sinceLine(n)], doodles: {}, pen: { line: "since" } }));
    t += since.length * step + 150;
    later(t, () => setSignature({ lines: signed.lines, doodles: { flourish: true }, pen: { doodle: "flourish" } }));
    later(t + 450, () => setSignature({ ...signed, pen: { doodle: "seal" } }));
    later(t + 1500, end);
  };

  /* during a sequence, a tap or click anywhere skips to its end */
  useEffect(() => {
    if (phase === "idle") return;
    const skip = () => finish.current();
    const arm = window.setTimeout(() => window.addEventListener("pointerdown", skip, { once: true }), 0);
    return () => {
      window.clearTimeout(arm);
      window.removeEventListener("pointerdown", skip);
    };
  }, [phase]);

  const head = <p className="gb-head">LE BON · GUEST BOOK</p>;
  const wallet = (name: string) => (
    <div className="login-wallet">
      <WalletButton member={{ name, stamps: passport.stamps, target: STAMPS_FOR_REWARD, number: passportNumber(name, todayIso()) }} />
    </div>
  );
  const memberPage = (name: string, since?: string, still = true, draft?: Signature | null) => {
    const lines: GuestLine[] = draft
      ? draft.lines
      : [{ key: "member", text: name, row: 0 }, ...(since ? [{ key: "since", text: `Member since ${longDate(since)}`, row: 1, size: "small" as const }] : [])];
    return <Writing lines={lines} doodles={draft ? draft.doodles : { seal: name, flourish: true }} still={still} />;
  };

  // already signed in (and not in the middle of a sign-in): their page in the book
  if (session && !busy && phase === "idle") {
    return (
      <GuestBook
        still
        pen={null}
        left={
          <div className="gb-left" data-testid="account-panel">
            {head}
            <h1 className="gb-title">Hello, {firstName(session.name)}.</h1>
            <p className="gb-lede">You&rsquo;re signed in as {session.email}.</p>
            {wallet(session.name)}
            <div className="login-actions">
              <Link href="/passport/" className="pill pill-ink">
                Open your Passport
              </Link>
              <Link href="/account/" className="pill pill-ghost">
                Your account
              </Link>
              <button type="button" className="pill pill-ghost" onClick={() => void auth.signOut()} data-testid="log-out">
                Sign out
              </button>
            </div>
          </div>
        }
        right={<div className="gb-right gb-right--signed">{memberPage(session.name, session.since)}</div>}
      />
    );
  }

  const done = phase !== "idle";
  const status =
    phase === "signin"
      ? `Signed in. Welcome back, ${firstName(session?.name ?? "")}.`
      : phase === "signup"
        ? `You're in the book. Welcome, ${firstName(values.name.trim())}.`
        : shake
          ? "Please check your details."
          : "";

  const field = (key: Field, label: string, type: string, autoComplete: string, extra?: ReactNode) => (
    <div className="gb-field" data-field={key}>
      <label className="gb-label-wrap">
        <span className="gb-label">{label}</span>
        <input
          name={key}
          type={type}
          // the password is left uncontrolled (no value prop): React would mirror it into the DOM's value attribute
          {...(key === "password" ? {} : { value: values[key] })}
          autoComplete={autoComplete}
          spellCheck={false}
          aria-invalid={errors[key] ? true : undefined}
          aria-describedby={errors[key] ? `${uid}-${key}-error` : undefined}
          onChange={(e) => {
            setValues({ ...values, [key]: e.target.value });
            if (key !== "birthday") setLive(key);
            // typing again clears a scribbled-out try
            if (phase === "idle" && (ink.scribble || ink.note)) {
              stop();
              setInk({});
            }
          }}
          onFocus={() => setLive(key === "birthday" ? null : key)}
          onBlur={() => setLive((l) => (l === key ? null : l))}
          disabled={done}
          data-testid={`login-${key}`}
        />
      </label>
      {ink.scribble === key && (
        <svg className="gb-mark gb-scribble" viewBox="0 0 360 32" preserveAspectRatio="none" data-doodle="scribble" data-testid="gb-scribble" aria-hidden="true">
          <path d={SCRIBBLE} pathLength={1} />
        </svg>
      )}
      {key === "email" && ink.underline && <span className="gb-underline" data-doodle="underline" data-testid="gb-underline" aria-hidden="true" />}
      {extra}
      {errors[key] && (
        <p id={`${uid}-${key}-error`} className="login-error" data-testid={`error-${key}`}>
          {errors[key]}
        </p>
      )}
    </div>
  );

  const welcomed = welcome && signup && session;
  const left = welcomed ? (
    /* a new member: in the book, the wallet badge here, then on to the passport */
    <div className="gb-left" data-testid="signup-welcome" role="status">
      {head}
      <h1 className="gb-title">Welcome, {firstName(session.name)}.</h1>
      <p className="gb-lede">Your first stamp is on us. Keep your passport on your phone, or open it now.</p>
      {wallet(session.name)}
      <div className="login-actions">
        <Link href="/passport/" className="pill pill-ink" data-testid="signup-continue">
          Open your Passport
        </Link>
      </div>
    </div>
  ) : (
    <div className="gb-left">
      {head}
      <h1 className="gb-title">{signup ? "Sign the book." : "Welcome back."}</h1>
      <p className="gb-lede">Sign in to collect your stamps and keep your favourites.</p>
      {/* the two tabs: paper bookmarks sticking out of the page's edge */}
      <div className="gb-tabs" role="tablist" aria-label="Sign in or create an account">
        <button type="button" role="tab" aria-selected={!signup} onClick={() => switchMode("login", true)} data-testid="tab-login">
          Sign in
        </button>
        <button type="button" role="tab" aria-selected={signup} onClick={() => switchMode("signup", true)} data-testid="tab-signup">
          Create account
        </button>
      </div>
      <button type="button" className="gb-to-writing" onClick={toWriting} data-testid="gb-to-writing">
        {signup ? "Sign the book" : "Sign in"} <span aria-hidden="true">→</span>
      </button>
      {!liveSite && <p className="demo-note">Demo account: saved in this browser only. Don&rsquo;t reuse a real password.</p>}
    </div>
  );

  const right =
    signature && signup ? (
      <div className="gb-right gb-right--signed">{memberPage(values.name.trim(), undefined, reduced, signature)}</div>
    ) : (
      <div className="gb-right">
        <button type="button" className="gb-back" onClick={() => setPage("left")} data-testid="gb-back">
          <span aria-hidden="true">←</span> {signup ? "Sign the book" : "Welcome back"}
        </button>
        <form ref={formRef} className="gb-form" onSubmit={submit} noValidate data-testid={`${mode}-form`} data-ready={hydrated || undefined}>
          {signup && field("name", "Your name", "text", "name")}
          {field("email", "Email", "email", "email")}
          {field("password", "Password", "password", signup ? "new-password" : "current-password", values.password ? <Padlock /> : null)}
          {signup && field("birthday", "Birthday (optional)", "date", "bday")}
          {errors.form && (
            <p className="login-error" role="alert" data-testid="error-form">
              {errors.form}
            </p>
          )}
          <div className="gb-notes" aria-hidden="true">
            {ink.note && <Note id={ink.note.key} text={ink.note.text} still={reduced} />}
            {ink.cup && <Writing lines={[]} doodles={{ cup: true }} />}
          </div>
          <button type="submit" className="gb-stamp" disabled={busy || done} data-pressed={busy || done || undefined} data-testid={`${mode}-submit`}>
            {signup ? "Sign the book" : "Sign in"}
          </button>
        </form>
      </div>
    );

  const pen: PenTarget = signature?.pen ?? ink.pen ?? (live ? { field: live } : null);
  return (
    <>
      <GuestBook
        left={left}
        right={right}
        pen={pen}
        turn={turn}
        shake={shake}
        still={reduced}
        page={page}
        penKey={`${values.name}|${values.email}|${values.password.length}|${ink.note?.text ?? ""}|${signature?.lines.map((l) => l.text).join("|") ?? ""}`}
      />
      <p className="sr-only" role="status" data-testid="login-status">
        {status}
      </p>
    </>
  );
}
