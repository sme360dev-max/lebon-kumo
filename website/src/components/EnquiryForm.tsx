"use client";

import { type FormEvent, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { bookingDays, formatTime, shortDate, slotGroups, toIsoDate } from "@/lib/booking";
import {
  CATERING_PEOPLE,
  type EnquiryErrors,
  type EnquiryField,
  type EnquiryInput,
  type EnquiryKind,
  FUNCTION_GUESTS,
  enquirySummary,
  formatPP,
  occasions,
  packages,
  platters,
  plattersFor,
  validateEnquiry,
} from "@/lib/functions";
import { business } from "@/lib/content";
import { type SavedEnquiry, submitEnquiry } from "@/lib/store";
import { live } from "@/lib/api";
import { draftGuests, readDraft, saveDraft } from "@/lib/book-draft";
import { IconArrowRight, IconClose, IconMinus, IconPlus } from "@/components/Icons";
import { BookScene } from "@/components/BookScene";
import { goToBookTab } from "@/components/BookTabs";

const HEAD: Record<EnquiryKind, [string, string, string]> = {
  function: ["Functions", "Host it at Le Bon.", "Birthdays, showers, work catch-ups. Tell us the plan; we\u2019ll call you with a quote."],
  catering: ["Catering", "Platters, sorted.", "Pick-up or delivery, from our menu. Tell us how many; we\u2019ll call you with a quote."],
};

type Picker = "date" | "time" | null;
const noSubscription = () => () => {};
/** the order the sentence reads in: the first problem in this order takes the focus */
const order: EnquiryField[] = ["occasion", "people", "date", "time", "package", "platters", "phone", "email", "notes"];

/**
 * Function or catering: a quote request in the same fill-in-the-sentence
 * style as a table booking. Nothing is confirmed: Le Bon calls back with a
 * quote. Sent to the backend when live, kept in this browser in the demo; listed under My bookings. Functions take
 * 9-40: below that a table is suggested, above it a call. What's typed carries
 * over from and to the other tabs (lib/book-draft).
 */
export function EnquiryForm({ kind }: { kind: EnquiryKind }) {
  const uid = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const hydrated = useSyncExternalStore(noSubscription, () => true, () => false);
  const range = kind === "function" ? FUNCTION_GUESTS : CATERING_PEOPLE;
  const [people, setPeople] = useState(() => draftGuests(range.min, range.max, 20));
  const [edge, setEdge] = useState<"under" | "over" | null>(null);
  const [occasion, setOccasion] = useState("birthday");
  const [packageId, setPackageId] = useState("brunch-table");
  const [method, setMethod] = useState<"pick-up" | "delivery">("pick-up");
  // the scene moves on to "on the way" once pick-up / delivery has been chosen
  const [methodChosen, setMethodChosen] = useState(false);
  const [counts, setCounts] = useState<Record<string, number>>({ mixed: 2 });
  const [date, setDate] = useState(() => readDraft().date);
  const [time, setTime] = useState(() => readDraft().time);
  const [phone, setPhone] = useState(() => readDraft().phone);
  const [email, setEmail] = useState(() => readDraft().email);
  // the other tabs pick up what's typed here
  useEffect(() => saveDraft({ date, time, phone, email }), [date, time, phone, email]);
  const [notes, setNotes] = useState("");
  const [picker, setPicker] = useState<Picker>(null);
  const [submitted, setSubmitted] = useState(false);
  const [sent, setSent] = useState<SavedEnquiry | null>(null);
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState("");

  const input = (): EnquiryInput =>
    kind === "function"
      ? { kind, people, date, time, phone, email, notes, occasion, packageId }
      : { kind, people, date, time, phone, email, notes, method, platters: counts };
  const isPast = (iso: string) => iso < toIsoDate(new Date());

  // errors show (and update live) once a submit has been tried
  const errors: EnquiryErrors = submitted ? validateEnquiry(input(), isPast) : {};

  useEffect(() => {
    if (!picker) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setPicker(null);
      formRef.current?.querySelector<HTMLElement>(`[data-field="${picker}"]`)?.focus();
    };
    document.addEventListener("keydown", onKey);
    formRef.current?.querySelector<HTMLElement>(".bk-tray-panel button:not([disabled])")?.focus({ preventScroll: true });
    return () => document.removeEventListener("keydown", onKey);
  }, [picker]);

  const step = (delta: number) => {
    const next = people + delta;
    // past the range the stepper stops, and says what fits instead (functions only; catering simply stops)
    if (next < range.min) return setEdge(kind === "function" ? "under" : null);
    if (next > range.max) return setEdge(kind === "function" ? "over" : null);
    setEdge(null);
    setPeople(next);
    saveDraft({ guests: next });
  };
  const setCount = (id: string, n: number) => setCounts((c) => ({ ...c, [id]: Math.max(0, Math.min(20, n)) }));

  const chooseDate = (iso: string) => {
    setDate(iso);
    const free = slotGroups(iso).some((g) => g.slots.some((s) => s.time === time && !s.disabled));
    if (!free) setTime("");
    setPicker(free && time ? null : "time");
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (sending) return;
    setSubmitted(true);
    setFailed("");
    setPicker(null);
    const found = validateEnquiry(input(), isPast);
    const first = order.find((field) => found[field]);
    if (first) {
      formRef.current?.querySelector<HTMLElement>(`[data-field="${first}"]`)?.focus();
      return;
    }
    const data = input();
    const details: Record<string, string | number> =
      kind === "function"
        ? { occasion, package: packages.find((p) => p.id === packageId)?.name ?? packageId }
        : { method, ...Object.fromEntries(Object.entries(counts).filter(([, n]) => n > 0).map(([id, n]) => [platters.find((p) => p.id === id)?.name ?? id, n])) };
    setSending(true);
    const result = await submitEnquiry({ kind, summary: enquirySummary(data), people, date, time, phone: phone.trim(), email: email.trim(), notes: notes.trim(), details });
    setSending(false);
    if (result.ok) setSent(result.saved);
    else setFailed(Object.values(result.errors)[0] ?? result.error);
  };

  const pkg = packages.find((p) => p.id === packageId) ?? packages[0];
  const needed = plattersFor(people);
  const describe = (field: EnquiryField) => (errors[field] ? `${uid}-${field}-error` : undefined);
  const error = (field: EnquiryField) =>
    errors[field] ? (
      <p id={`${uid}-${field}-error`} className="bk-error" data-testid={`error-${field}`}>
        {errors[field]}
      </p>
    ) : null;

  const platterTotal = Object.values(counts).reduce((a, b) => a + b, 0);
  const scene = (
    <BookScene
      kind={kind}
      count={sent ? sent.people : people}
      done={Boolean(sent)}
      occasion={occasion}
      boards={platterTotal}
      method={method}
      methodChosen={methodChosen}
      whenSet={Boolean(date && time)}
      caption={kind === "function" ? `${sent ? sent.people : people} guests` : undefined}
      card={{
        title: sent ? "QUOTE REQUESTED" : kind === "function" ? "FUNCTION" : "CATERING",
        name: kind === "function" ? `${occasion[0].toUpperCase()}${occasion.slice(1)}` : `${people} people`,
        when: [date ? shortDate(date) : "", time ? formatTime(time) : ""].filter(Boolean).join(" · ") || "Day · time",
      }}
      label={kind === "function" ? `A party of ${people} around a long table` : `We cook, you host: platters for ${people} people, from our kitchen to your place`}
      testId={kind === "function" ? "function-scene" : "platter-scene"}
    />
  );
  const head = (
    <header className="bk-head">
      <p className="pg-eyebrow">{HEAD[kind][0]}</p>
      <h1 className="pg-h1">{HEAD[kind][1]}</h1>
      <p className="pg-line">{HEAD[kind][2]}</p>
    </header>
  );

  if (sent) {
    return (
      <div className="bk-grid">
        {head}
        <div className="bk-scene">{scene}</div>
        <div className="bk-form" role="status" data-testid="enquiry-sent">
          <p className="bk-sentence bk-sentence--done">Thanks — we&rsquo;ll call you within 24 hours with a quote.</p>
          <p className="bk-received">
            {sent.summary}, {shortDate(sent.date)} at {formatTime(sent.time)}. We&rsquo;ll call you on <span className="tabular-nums">{sent.phone}</span>.
          </p>
          <div className="bk-actions">
            <button type="button" className="pill pill-ghost" onClick={() => setSent(null)} data-testid="enquiry-again">
              Change details
            </button>
          </div>
          <p className="pg-quiet bk-demo">
            {live
              ? `Sent to Le Bon. Reference ${sent.reference}. The team will call you with a quote; signed in, it's listed under My bookings.`
              : `Demo only: this request stayed in your browser and was not sent to the café. Reference ${sent.reference}. It’s listed under My bookings.`}
          </p>
        </div>
      </div>
    );
  }

  const days = hydrated ? bookingDays() : [];
  const groups = hydrated ? slotGroups(date) : [];
  const dayLabel = date ? shortDate(date) : "";
  const timeLabel = time ? formatTime(time) : "";

  const stepper = (
    <span className="bk-token bk-stepper" role="group" aria-label={kind === "function" ? "Guests" : "People"} data-invalid={errors.people ? true : undefined}>
      <button type="button" onClick={() => step(-1)} disabled={kind === "catering" && people <= range.min} aria-label="One fewer" data-testid="people-minus">
        <IconMinus size={14} />
      </button>
      <output className="bk-token-value bk-token-value--wide" aria-live="polite" data-testid="people-value">
        {people} {kind === "function" ? "guests" : "people"}
      </output>
      <button type="button" onClick={() => step(1)} disabled={kind === "catering" && people >= range.max} aria-label="One more" data-field="people" data-testid="people-plus">
        <IconPlus size={14} />
      </button>
    </span>
  );
  const dayToken = (
    <button
      type="button"
      className="bk-token bk-token-btn"
      data-field="date"
      data-empty={!date || undefined}
      aria-haspopup="dialog"
      aria-expanded={picker === "date"}
      data-invalid={errors.date ? true : undefined}
      aria-describedby={describe("date")}
      onClick={() => setPicker(picker === "date" ? null : "date")}
      data-testid="token-date"
    >
      {dayLabel || "a day"}
    </button>
  );
  const timeToken = (
    <button
      type="button"
      className="bk-token bk-token-btn"
      data-field="time"
      data-empty={!time || undefined}
      aria-haspopup="dialog"
      aria-expanded={picker === "time"}
      data-invalid={errors.time ? true : undefined}
      aria-describedby={describe("time")}
      onClick={() => setPicker(picker === "time" ? null : "time")}
      data-testid="token-time"
    >
      {timeLabel || "a time"}
    </button>
  );
  /** an inline select styled as a token */
  const selectToken = (field: EnquiryField, value: string, onChange: (v: string) => void, options: Array<[string, string]>, label: string, testId: string) => (
    <span className="bk-token bk-select" data-invalid={errors[field] ? true : undefined}>
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} data-field={field} data-testid={testId}>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </span>
  );

  return (
    <div className="bk-grid">
      {head}
      <div className="bk-scene">{scene}</div>
      <form ref={formRef} className="bk-form" onSubmit={submit} noValidate data-testid={`${kind}-form`} data-ready={hydrated || undefined}>
        {kind === "function" ? (
          <p className="bk-sentence">
            A {selectToken("occasion", occasion, setOccasion, occasions.map((o) => [o, o]), "Occasion", "token-occasion")} for {stepper} on {dayToken} at {timeToken}
            , with the {selectToken("package", packageId, setPackageId, packages.map((p) => [p.id, p.name]), "Package", "token-package")} package.
          </p>
        ) : (
          <p className="bk-sentence">
            Platters for {stepper},{" "}
            {selectToken(
              "people",
              method,
              (v) => {
                setMethod(v as "pick-up" | "delivery");
                setMethodChosen(true);
              },
              [
                ["pick-up", "pick-up"],
                ["delivery", "delivery"],
              ],
              "Pick-up or delivery",
              "token-method",
            )}
            , on {dayToken} at {timeToken}.
          </p>
        )}

        {picker && (
          <div className="bk-tray" role="dialog" aria-label={picker === "date" ? "Choose a day" : "Choose a time"} data-testid={`picker-${picker}`}>
            <button type="button" className="bk-tray-scrim" onClick={() => setPicker(null)} aria-label="Close" tabIndex={-1} />
            <div className="bk-tray-panel">
              <div className="bk-tray-head">
                <p className="bk-tray-title">{picker === "date" ? "Choose a day" : date ? `Choose a time for ${dayLabel}` : "Choose a time"}</p>
                <button type="button" className="bk-tray-close" onClick={() => setPicker(null)} aria-label="Close">
                  <IconClose size={16} />
                </button>
              </div>
              {picker === "date" ? (
                <ul className="bk-chips" data-testid="day-chips">
                  {days.map((day) => (
                    <li key={day.iso}>
                      <button type="button" className="bk-chip" aria-pressed={date === day.iso} disabled={day.disabled} onClick={() => chooseDate(day.iso)} data-day={day.iso}>
                        {day.label}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                groups.map((group) => (
                  <div key={group.label} className="bk-slot-group">
                    <p className="bk-slot-label">{group.label}</p>
                    <ul className="bk-chips">
                      {group.slots.map((slot) => (
                        <li key={slot.time}>
                          <button
                            type="button"
                            className="bk-chip"
                            aria-pressed={time === slot.time}
                            disabled={slot.disabled}
                            onClick={() => {
                              setTime(slot.time);
                              setPicker(null);
                            }}
                            data-slot={slot.time}
                          >
                            {slot.label}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {kind === "function" && edge === "under" && (
          <p className="bk-quiet-line" role="status" data-testid="suggest-table">
            Fewer than {range.min}?{" "}
            <button type="button" onClick={() => goToBookTab("table")} data-testid="suggest-table-link">
              Book a table <IconArrowRight size={14} />
            </button>
          </p>
        )}
        {kind === "function" && edge === "over" && (
          <p className="bk-quiet-line" role="status" data-testid="suggest-call">
            <b>Over {range.max}?</b> Talk to us:{" "}
            <a href={business.phoneHref} data-testid="suggest-call-link">
              {business.phone}
            </a>
          </p>
        )}

        <div className="bk-errors">
          {error("occasion")}
          {error("people")}
          {error("date")}
          {error("time")}
          {error("package")}
        </div>

        {kind === "function" ? (
          <div className="fx-package" data-testid="package-detail">
            <p className="fx-package-name">
              {pkg.name} <span className="fx-price">{formatPP(pkg.perPerson)}</span>
            </p>
            <p className="fx-package-line">{pkg.line}</p>
            <ul className="fx-courses">
              {pkg.courses.map((course) => (
                <li key={course.label}>
                  <b>{course.label}:</b> {course.choices.map((c) => c.name).join(", ")}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="fx-platters" data-testid="platter-list">
            <ul>
              {platters.map((platter) => (
                <li key={platter.id} className="fx-platter">
                  <span>
                    <span className="fx-package-name">
                      {platter.name} <span className="fx-price">{formatPP(platter.perPerson)}</span>
                    </span>
                    <span className="fx-package-line">
                      {platter.line} Serves {platter.serves}.
                    </span>
                  </span>
                  <span className="qty" role="group" aria-label={`${platter.name} platters`}>
                    <button type="button" onClick={() => setCount(platter.id, (counts[platter.id] ?? 0) - 1)} disabled={!counts[platter.id]} aria-label={`One fewer ${platter.name} platter`} data-testid={`platter-minus-${platter.id}`}>
                      <IconMinus size={14} />
                    </button>
                    <span className="price" data-testid={`platter-qty-${platter.id}`}>
                      {counts[platter.id] ?? 0}
                    </span>
                    <button type="button" onClick={() => setCount(platter.id, (counts[platter.id] ?? 0) + 1)} aria-label={`One more ${platter.name} platter`} data-field={platter.id === "sandwich-bagel" ? "platters" : undefined} data-testid={`platter-plus-${platter.id}`}>
                      <IconPlus size={14} />
                    </button>
                  </span>
                </li>
              ))}
            </ul>
            <p className="fx-platters-note" data-testid="platter-note">
              {platterTotal} {platterTotal === 1 ? "platter" : "platters"} chosen; about {needed} {needed === 1 ? "feeds" : "feed"} {people} people.
            </p>
            {error("platters")}
          </div>
        )}
        <p className="pg-quiet">Demo pricing from Le Bon&rsquo;s menu prices; your quote may differ.</p>
        {kind === "function" && (
          <p className="bk-quiet-line" data-testid="suggest-catering">
            Hosting at home instead?{" "}
            <button type="button" onClick={() => goToBookTab("catering")} data-testid="suggest-catering-link">
              Let us cater it <IconArrowRight size={14} />
            </button>
          </p>
        )}

        <div className="bk-fields">
          <div className="bk-field">
            <label htmlFor={`${uid}-phone`}>Phone</label>
            <input id={`${uid}-phone`} name="phone" data-field="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="04xx xxx xxx" value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={errors.phone ? true : undefined} aria-describedby={describe("phone")} required />
            {error("phone")}
          </div>
          <div className="bk-field">
            <label htmlFor={`${uid}-email`}>
              Email <span>(optional)</span>
            </label>
            <input id={`${uid}-email`} name="email" data-field="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={errors.email ? true : undefined} aria-describedby={describe("email")} />
            {error("email")}
          </div>
          <div className="bk-field bk-field--wide">
            <label htmlFor={`${uid}-notes`}>
              Notes <span>(dietaries, budget)</span>
            </label>
            <input id={`${uid}-notes`} name="notes" data-field="notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Vegetarian, gluten free, a rough budget…" maxLength={600} aria-invalid={errors.notes ? true : undefined} aria-describedby={describe("notes")} />
            {error("notes")}
          </div>
        </div>

        <div className="bk-submit">
          <button type="submit" className="pill pill-ink bk-submit-btn" disabled={sending} aria-busy={sending} data-testid="enquiry-submit">
            {sending ? "Sending…" : "Request a quote"}
          </button>
          {failed && (
            <p className="bk-error" role="alert" data-testid="enquiry-error">
              {failed}
            </p>
          )}
          <p className="pg-quiet">{live ? "Nothing is booked until the café calls you back." : "Demo form: nothing is sent."}</p>
        </div>
      </form>
    </div>
  );
}
