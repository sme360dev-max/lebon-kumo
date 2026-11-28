"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, type PointerEvent as ReactPointerEvent, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { auth, firstName, useSession } from "@/lib/auth";
import { WalletButton } from "@/components/WalletButton";
import { AuthPassport, type BookPose, type CoverSeal } from "@/components/AuthPassport";
import { STAMPS_FOR_REWARD, passportNumber } from "@/lib/passport";
import { passportActions, usePassport } from "@/lib/store";
import { live } from "@/lib/api";

type Mode = "login" | "signup";
type Field = "name" | "email" | "password" | "birthday";
type Errors = Partial<Record<Field | "form", string>>;
type Phase = "idle" | "signin" | "signup";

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
/** bring the booklet into view for the sequence, if it has scrolled away */
const reveal = (reduced: boolean) => {
  const stage = document.querySelector(".login-stage");
  if (!stage) return;
  const box = stage.getBoundingClientRect();
  if (box.top < 0) window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
};
const todayIso = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};
/** holding "Press to emboss" this long (ms) presses the passport; a shorter press is a plain click */
const HOLD_FROM = 260;
const HOLD_FULL = 800;

/**
 * Sign in / Create account: "the Passport Atelier". The Le Bon Passport (AuthPassport) sits in the
 * centre of the light-blue field; under it, a form dock: one centred column with the heading, the two
 * tabs, the fields and the button. The form works at once; nothing waits on an animation.
 *  - Sign in: the booklet is shut, the generic Le Bon seal pressed blind into its cover. Nothing
 *    personal shows before auth. The cover lifts a little with the email's length (the email is never
 *    drawn). On success (1.8s, a tap skips): the blind seal becomes the member's own, gold foil flows
 *    into it from the centre, the monogram foils in, the cover opens toward the viewer, then /passport
 *    (or a same-site ?next=). A wrong password: one small shake, the inline error, the fields keep
 *    their values.
 *  - Create account: the cover lifts open and the identity page slides forward out of the booklet. The
 *    name is letterpressed into the page as it is typed, and the member's seal (lib/seal.ts: from the
 *    first + last name only) draws itself beside it. The button reads "Press to emboss": a click or
 *    Enter runs the press; press-and-hold drives it (letting go early springs back). After the account
 *    exists (2.5s, a tap skips): the page slides back in, the cover closes and dips under the press,
 *    the seal is foiled onto the cover, one sheen passes, the booklet turns toward the viewer over
 *    "Your story begins here.", then the wallet step. The first stamp is recorded in the store
 *    (/passport shows 1 / 8); no stamp is shown here.
 * Plain timers and CSS (no per-frame JS). Reduced motion: the final states, at once. All auth goes
 * through lib/auth.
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
  const [emailFocus, setEmailFocus] = useState(false);
  const [shake, setShake] = useState(0);
  const [phase, setPhase] = useState<Phase>("idle");
  // the sequences: where the booklet is, what its cover seal shows
  const [pose, setPose] = useState<BookPose | null>(null);
  const [seal, setSeal] = useState<CoverSeal>("generic");
  const [pressing, setPressing] = useState(false);
  const [sheen, setSheen] = useState(false);
  const [welcome, setWelcome] = useState(false);
  // the identity page's seal follows the name, a quarter of a second behind the typing
  const [sealName, setSealName] = useState("");
  const [hold, setHold] = useState(false);
  const timers = useRef<number[]>([]);
  const finish = useRef<() => void>(() => {});
  const formRef = useRef<HTMLFormElement>(null);
  const press = useRef<{ at: number; timer: number; fired: boolean } | null>(null);
  const swallowClick = useRef(false);
  useEffect(() => () => timers.current.forEach((id) => window.clearTimeout(id)), []);
  const later = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));

  const typedName = values.name.trim();
  useEffect(() => {
    const id = window.setTimeout(() => setSealName(typedName.length >= 2 ? typedName : ""), 250);
    return () => window.clearTimeout(id);
  }, [typedName]);

  const today = hydrated ? todayIso() : "";

  const switchMode = (next: Mode) => {
    setMode(next);
    setErrors({});
    window.history.replaceState(null, "", next === "signup" ? "/signup/" : "/login/");
  };

  const validate = (): Errors => {
    const next: Errors = {};
    if (mode === "signup" && values.name.trim().length < 2) next.name = "Please tell us your name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(values.email.trim())) next.email = "Enter a valid email address.";
    if (values.password.length < 8) next.password = "Use at least 8 characters.";
    return next;
  };

  const fail = (found: Errors) => {
    setErrors(found);
    setHold(false);
    // sign in: the booklet gives one small shake (its seal stays generic)
    if (mode === "login") setShake((n) => n + 1);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || phase !== "idle") return;
    const found = validate();
    if (Object.keys(found).length > 0) return fail(found);
    setBusy(true);
    const result =
      mode === "signup" ? await auth.signUp(values.name, values.email, values.password, values.birthday || undefined) : await auth.signIn(values.email, values.password);
    if (!result.ok) {
      setBusy(false);
      return fail({ form: result.error });
    }
    setErrors({});
    setHold(false);
    reveal(reduced);
    const stop = () => timers.current.forEach((id) => window.clearTimeout(id));

    if (mode === "login") {
      const go = () => router.push(nextTarget());
      setPhase("signin");
      setBusy(false);
      finish.current = () => {
        stop();
        go();
      };
      if (reduced) {
        // the final state at once: their seal, foiled; a short hold
        setSeal("foil");
        later(900, go);
        return;
      }
      // 0.00 their seal draws in (0.6s) · 0.60 foil flows in from the centre (0.5s) and the monogram foils in
      // 1.10 the cover opens toward the viewer · 1.80 on
      setSeal("morph");
      later(600, () => setSeal("foil"));
      later(1100, () => setPose("hello"));
      later(1800, go);
      return;
    }

    // a new member: the first stamp is on us, on the card itself (/passport reads 1 / 8 from the store).
    // Live, the server has already given it (and this call does nothing).
    passportActions.stamp("Welcome");
    setPhase("signup");
    setBusy(false);
    const end = () => {
      setSeal("foil");
      setPressing(false);
      setPose("won");
      setWelcome(true);
    };
    finish.current = () => {
      stop();
      end();
    };
    if (reduced) {
      setSeal("foil");
      setPose("won");
      later(700, end);
      return;
    }
    // 0.00 the page slides back in · 0.35 the cover closes · 0.85 the press: a 4px dip, the seal embossed and
    // foiled (from the centre) · 1.40 one sheen · 1.85 the booklet turns toward the viewer · 2.50 the wallet step
    setPose("in");
    later(350, () => setPose("closed"));
    later(850, () => {
      setPressing(true);
      setSeal("foil");
    });
    later(1400, () => setSheen(true));
    later(1850, () => {
      setPressing(false);
      setPose("won");
    });
    later(2500, end);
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

  /* "Press to emboss": a click (or Enter) submits as any button does. Held past a moment, the visitor drives
     the press: the page sinks back and the cover starts down for as long as they hold (CSS); held to the end,
     it submits; let go early, it springs back and nothing is sent. */
  const onPressDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (mode !== "signup" || busy || phase !== "idle" || event.button !== 0) return;
    const state = { at: Date.now(), timer: 0, fired: false };
    press.current = state;
    const begin = window.setTimeout(() => press.current === state && setHold(true), HOLD_FROM);
    state.timer = window.setTimeout(() => {
      if (press.current !== state) return;
      state.fired = true;
      swallowClick.current = true; // the release that follows is not a second submit
      formRef.current?.requestSubmit();
    }, HOLD_FULL + HOLD_FROM);
    timers.current.push(begin, state.timer);
  };
  const onPressUp = () => {
    const state = press.current;
    if (!state) return;
    press.current = null;
    window.clearTimeout(state.timer);
    if (state.fired) return;
    if (Date.now() - state.at >= HOLD_FROM) {
      // let go early: spring back, send nothing
      swallowClick.current = true;
      setHold(false);
      window.setTimeout(() => (swallowClick.current = false), 80);
    }
  };

  // already signed in (and not in the middle of a sign-in): their passport, shut, their seal on it
  if (session && !busy && phase === "idle") {
    return (
      <div className="login-grid">
        <AuthPassport pose="closed" seal="foil" member={session.name} still />
        <div className="login-form" data-testid="account-panel">
          <h1 className="pg-h1">Hello, {firstName(session.name)}.</h1>
          <p className="pg-line mt-3">You&rsquo;re signed in as {session.email}.</p>
          <div className="login-wallet">
            <WalletButton member={{ name: session.name, stamps: passport.stamps, target: STAMPS_FOR_REWARD, number: passportNumber(session.name, todayIso()) }} />
          </div>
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
      </div>
    );
  }

  const field = (key: Field, label: string, type: string, autoComplete: string) => (
    <div>
      <label className="uline">
        <input
          name={key}
          type={type}
          value={values[key]}
          placeholder=" "
          autoComplete={autoComplete}
          aria-invalid={errors[key] ? true : undefined}
          aria-describedby={errors[key] ? `${uid}-${key}-error` : undefined}
          onChange={(e) => setValues({ ...values, [key]: e.target.value })}
          onFocus={key === "email" ? () => setEmailFocus(true) : undefined}
          onBlur={key === "email" ? () => setEmailFocus(false) : undefined}
          data-testid={`login-${key}`}
        />
        <span>{label}</span>
      </label>
      {errors[key] && (
        <p id={`${uid}-${key}-error`} className="login-error" data-testid={`error-${key}`}>
          {errors[key]}
        </p>
      )}
    </div>
  );

  /* the booklet follows the form */
  const signup = mode === "signup";
  const done = phase !== "idle";
  const rest: BookPose = signup ? "open" : emailFocus || values.email ? "peek" : "closed";
  const book = pose ?? rest;
  // sign in: the cover lifts a little more with every character of the email, easing out as it rises
  const typed = Math.min(1, values.email.length / 22);
  const lift = book === "peek" ? 0.2 + (1 - (1 - typed) * (1 - typed)) * 0.8 : 0;
  // the member's own seal: only once they are in
  const member = done ? (session?.name ?? typedName) : "";
  const status =
    phase === "signin"
      ? `Signed in. Welcome back, ${firstName(member)}.`
      : phase === "signup"
        ? `Your passport is made. Welcome, ${firstName(member)}.`
        : shake
          ? "Please check your details."
          : "";

  const welcomed = welcome && signup && session;
  return (
    <div className="login-grid">
      <AuthPassport
        pose={book}
        lift={lift}
        nudge={signup ? 0 : values.password.length}
        typed={values.email.length + values.name.length}
        shake={shake}
        seal={seal}
        member={member}
        pressing={pressing}
        hold={hold && !done}
        sheen={sheen}
        pageName={signup ? typedName : ""}
        pageSeal={signup ? sealName : ""}
        memberNo={signup && sealName && today ? passportNumber(sealName, today) : ""}
        since={signup ? today : ""}
        caption={phase === "signup" && (book === "won" || welcome) ? "Your story begins here." : undefined}
        status={status}
      />
      <div className="login-form">
        {welcomed ? (
          /* a new member: the passport is made, the wallet badge is here, then on to the passport */
          <div className="login-welcome" data-testid="signup-welcome" role="status">
            <h1 className="pg-h1">Welcome, {firstName(session.name)}.</h1>
            <p className="pg-line mt-3">Your first stamp is on us. Keep your passport on your phone, or open it now.</p>
            <div className="login-wallet">
              <WalletButton member={{ name: session.name, stamps: passport.stamps, target: STAMPS_FOR_REWARD, number: passportNumber(session.name, todayIso()) }} />
            </div>
            <div className="login-actions">
              <Link href="/passport/" className="pill pill-ink" data-testid="signup-continue">
                Open your Passport
              </Link>
            </div>
          </div>
        ) : (
          <>
            <h1 className="pg-h1">{signup ? "Create your passport." : "Welcome back."}</h1>
            <div className="login-tabs" role="tablist" aria-label="Sign in or create an account">
              <button type="button" role="tab" aria-selected={mode === "login"} onClick={() => switchMode("login")} data-testid="tab-login">
                Sign in
              </button>
              <button type="button" role="tab" aria-selected={signup} onClick={() => switchMode("signup")} data-testid="tab-signup">
                Create account
              </button>
            </div>
            <form ref={formRef} className="login-fields" onSubmit={submit} noValidate data-testid={`${mode}-form`} data-ready={hydrated || undefined}>
              {signup && field("name", "Your name", "text", "name")}
              {field("email", "Email", "email", "email")}
              {field("password", "Password", "password", signup ? "new-password" : "current-password")}
              {signup && field("birthday", "Birthday (optional)", "date", "bday")}
              {errors.form && (
                <p className="login-error" role="alert" data-testid="error-form">
                  {errors.form}
                </p>
              )}
              <button
                type="submit"
                className={`pill pill-ink login-submit${signup ? " login-emboss" : ""}`}
                disabled={busy || done}
                data-pressed={busy || done || hold || undefined}
                onPointerDown={onPressDown}
                onPointerUp={onPressUp}
                onPointerLeave={onPressUp}
                onPointerCancel={onPressUp}
                onContextMenu={signup ? (event) => event.preventDefault() : undefined}
                onClick={(event) => {
                  if (!swallowClick.current) return;
                  swallowClick.current = false;
                  event.preventDefault();
                }}
                data-testid={`${mode}-submit`}
              >
                {signup ? "Press to emboss" : "Sign in"}
              </button>
              {signup && <p className="login-hint">Click, or press and hold.</p>}
              {!live && <p className="demo-note">Demo account: saved in this browser only. Don&rsquo;t reuse a real password.</p>}
            </form>
          </>
        )}
      </div>
    </div>
  );
}
