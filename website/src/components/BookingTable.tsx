"use client";

import { type FormEvent, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import {
  type BookingErrors,
  type BookingField,
  type BookingInput,
  MAX_GUESTS,
  MAX_NOTES,
  bookingDays,
  bookingIcs,
  formatTime,
  shortDate,
  slotGroups,
  validateBooking,
} from "@/lib/booking";
import { business, copy } from "@/lib/content";
import { type SavedBooking, submitBooking } from "@/lib/store";
import { live } from "@/lib/api";
import { TABLE_GUESTS, draftGuests, readDraft, saveDraft } from "@/lib/book-draft";
import { BookScene } from "@/components/BookScene";
import { goToBookTab } from "@/components/BookTabs";
import { IconArrowRight, IconClose, IconMinus, IconPlus } from "@/components/Icons";

/** the form starts from whatever was typed on another tab (lib/book-draft) */
const startValues = (): BookingInput => {
  const d = readDraft();
  return { name: d.name, phone: d.phone, email: d.email, date: d.date, time: d.time, guests: String(draftGuests(TABLE_GUESTS.min, TABLE_GUESTS.max, 2)), notes: "" };
};
const TIP_KEY = "lebon.book.function-tip";
/** the order the sentence reads in: the first problem in this order takes the focus */
const order: BookingField[] = ["guests", "date", "time", "name", "phone", "email", "notes"];
type Picker = "date" | "time" | null;

const noSubscription = () => () => {};

/**
 * "Set your table": the booking request as one sentence with editable tokens
 * (guests stepper, day chips, time chips, name), the contact details below,
 * and a painted table where the guests take their seats as you go (BookScene). A
 * table seats 1-8: from 6 a card suggests a function (once a visit, dismissible),
 * and trying a 9th guest stops at 8 and the card offers the switch. What's typed carries over to the other tabs.
 * Validation is lib/booking's (the backend checks the same rules). Live, the request goes to the café
 * (lib/store submitBooking); in the demo it stays in this browser.
 */
export function BookingTable() {
  const uid = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState<BookingInput>(startValues);
  const [overflow, setOverflow] = useState(false);
  const [tipClosed, setTipClosed] = useState(() => typeof window !== "undefined" && window.sessionStorage.getItem(TIP_KEY) === "1");
  const [errors, setErrors] = useState<BookingErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const [confirmed, setConfirmed] = useState<SavedBooking | null>(null);
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState("");
  const [picker, setPicker] = useState<Picker>(null);
  // "today" is only known in the browser (the page is pre-built)
  const hydrated = useSyncExternalStore(noSubscription, () => true, () => false);

  const guests = Math.max(1, Math.min(MAX_GUESTS, Number(values.guests) || 1));
  // the other tabs pick up what's typed here
  useEffect(() => saveDraft({ date: values.date, time: values.time, name: values.name, phone: values.phone, email: values.email }), [values]);
  // a click past the limit gives the scene one small shake
  const [bump, setBump] = useState(0);
  const setGuests = (n: number) => {
    if (n > MAX_GUESTS) {
      setBump((b) => b + 1);
      return setOverflow(true); // the + stops at 8, and a function is suggested
    }
    setOverflow(false);
    saveDraft({ guests: n });
    update("guests", String(n));
  };
  const closeTip = () => {
    setTipClosed(true);
    window.sessionStorage.setItem(TIP_KEY, "1");
  };
  const dayLabel = values.date ? shortDate(values.date) : "";
  const timeLabel = values.time ? formatTime(values.time) : "";

  const focusField = (field: string) => formRef.current?.querySelector<HTMLElement>(`[data-field="${field}"]`)?.focus();

  const apply = (next: BookingInput) => {
    setValues(next);
    if (submitted) {
      const result = validateBooking(next);
      setErrors(result.ok ? {} : result.errors);
    }
  };
  const update = (field: BookingField, value: string) => apply({ ...values, [field]: value });

  const chooseDate = (iso: string) => {
    // a time that has already gone on the new day is cleared
    const stillFree = slotGroups(iso).some((group) => group.slots.some((slot) => slot.time === values.time && !slot.disabled));
    const next = { ...values, date: iso, time: stillFree ? values.time : "" };
    apply(next);
    if (next.time) {
      setPicker(null);
      focusField("date");
    } else setPicker("time");
  };
  const chooseTime = (time: string) => {
    update("time", time);
    setPicker(null);
    focusField("time");
  };

  // Escape closes an open picker and hands the focus back to its token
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

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (sending) return;
    setSubmitted(true);
    setPicker(null);
    setFailed("");
    const result = validateBooking(values);
    if (!result.ok) {
      setErrors(result.errors);
      const first = order.find((field) => result.errors[field]);
      if (first) focusField(first);
      return;
    }
    setErrors({});
    setSending(true);
    const sent = await submitBooking(result.booking);
    setSending(false);
    if (sent.ok) return setConfirmed(sent.saved);
    // the server's own checks (live): per field when it names one, else one line
    const serverErrors = Object.fromEntries(Object.entries(sent.errors).filter(([field]) => order.includes(field as BookingField))) as BookingErrors;
    setErrors(serverErrors);
    if (Object.keys(serverErrors).length === 0) setFailed(sent.error);
  };

  const describe = (field: BookingField) => (errors[field] ? `${uid}-${field}-error` : undefined);
  const error = (field: BookingField) =>
    errors[field] ? (
      <p id={`${uid}-${field}-error`} className="bk-error" data-testid={`error-${field}`}>
        {errors[field]}
      </p>
    ) : null;

  const shownName = (confirmed?.name ?? values.name).trim();
  const when = [confirmed ? shortDate(confirmed.date) : dayLabel, confirmed ? formatTime(confirmed.time) : timeLabel].filter(Boolean).join(" · ");
  const seatedNow = confirmed ? confirmed.guests : guests;
  const scene = (
    <div className="bk-scene">
      <BookScene
        kind="table"
        count={seatedNow}
        done={Boolean(confirmed)}
        bump={bump}
        label={`A table for ${seatedNow}${shownName ? `, reserved for ${shownName}` : ""}${when ? `, ${when}` : ""}`}
        testId="table-scene"
      />
    </div>
  );

  const head = (
    <header className="bk-head">
      <p className="pg-eyebrow">{copy.book.table.kicker}</p>
      <h1 className="pg-h1">{copy.book.table.title}</h1>
      <p className="pg-line">{copy.book.table.line}</p>
    </header>
  );

  if (confirmed) {
    const ics = bookingIcs(confirmed, confirmed.reference, { name: "Le Bon Coffee House & Bar", address: business.address, phone: business.phone });
    return (
      <div className="bk-grid">
        {head}
        {scene}
        <div className="bk-form" role="status" data-testid="booking-confirmation">
          <p className="bk-sentence bk-sentence--done">
            A table for <b>{confirmed.guests === 1 ? "1 guest" : `${confirmed.guests} guests`}</b> on <b>{shortDate(confirmed.date)}</b> at <b>{formatTime(confirmed.time)}</b>, under the
            name <b>{confirmed.name}</b>.
          </p>
          <p className="bk-received">
            Request received, {confirmed.name.split(" ")[0]}. We&rsquo;ll call you on <span className="tabular-nums">{confirmed.phone}</span> to confirm.
          </p>
          <div className="bk-actions">
            <button type="button" className="pill pill-ghost" onClick={() => setConfirmed(null)} data-testid="booking-change">
              Change details
            </button>
            <a className="pill pill-ink" href={`data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`} download="le-bon-table.ics" data-testid="booking-ics">
              Add to calendar (.ics)
            </a>
          </div>
          {live ? (
            <p className="pg-quiet bk-demo">
              Sent to Le Bon. Reference {confirmed.reference}. The team will call to confirm; questions in the meantime:{" "}
              <a href={business.phoneHref} className="underline underline-offset-4">
                {business.phone}
              </a>
              .
            </p>
          ) : (
            <p className="pg-quiet bk-demo">
              Demo only: this request stayed in your browser and was not sent to the café. Reference {confirmed.reference}. To book for real, call{" "}
              <a href={business.phoneHref} className="underline underline-offset-4">
                {business.phone}
              </a>
              .
            </p>
          )}
        </div>
      </div>
    );
  }

  const days = hydrated ? bookingDays(new Date(), 14, (weekday) => business.week[weekday] !== null) : [];
  const groups = hydrated && values.date ? slotGroups(values.date) : hydrated ? slotGroups("") : [];

  return (
    <div className="bk-grid">
      {head}
      {scene}
      <form ref={formRef} className="bk-form" onSubmit={submit} noValidate data-testid="booking-form" data-ready={hydrated || undefined}>
        <p className="bk-sentence">
          A table for{" "}
          <span className="bk-token bk-stepper" role="group" aria-label="Guests" data-invalid={errors.guests ? true : undefined}>
            <button type="button" onClick={() => setGuests(guests - 1)} disabled={guests <= 1} aria-label="One guest fewer" data-testid="guests-minus">
              <IconMinus size={14} />
            </button>
            <output className="bk-token-value" aria-live="polite" data-testid="guests-value">
              {guests === 1 ? "1 guest" : `${guests} guests`}
            </output>
            <button type="button" onClick={() => setGuests(guests + 1)} aria-label="One guest more" aria-describedby={overflow ? `${uid}-overflow` : undefined} data-field="guests" data-testid="guests-plus">
              <IconPlus size={14} />
            </button>
          </span>{" "}
          <br className="bk-br" />
          on{" "}
          <button
            type="button"
            className="bk-token bk-token-btn"
            data-field="date"
            data-empty={!values.date || undefined}
            aria-haspopup="dialog"
            aria-expanded={picker === "date"}
            data-invalid={errors.date ? true : undefined}
            aria-describedby={describe("date")}
            onClick={() => setPicker(picker === "date" ? null : "date")}
            data-testid="token-date"
          >
            {dayLabel || "a day"}
          </button>{" "}
          at{" "}
          <button
            type="button"
            className="bk-token bk-token-btn"
            data-field="time"
            data-empty={!values.time || undefined}
            aria-haspopup="dialog"
            aria-expanded={picker === "time"}
            data-invalid={errors.time ? true : undefined}
            aria-describedby={describe("time")}
            onClick={() => setPicker(picker === "time" ? null : "time")}
            data-testid="token-time"
          >
            {timeLabel || "a time"}
          </button>
          , <br className="bk-br" />
          under the name{" "}
          <span className="bk-token bk-name" data-value={values.name || "your name"}>
            <input
              name="name"
              data-field="name"
              value={values.name}
              onChange={(event) => update("name", event.target.value)}
              placeholder="your name"
              aria-label="Your name"
              aria-invalid={errors.name ? true : undefined}
              aria-describedby={describe("name")}
              autoComplete="name"
              size={1}
              maxLength={70}
              data-testid="token-name"
            />
          </span>
          .
        </p>

        {/* the picker for the open token: a tray under the sentence, a bottom sheet on phones */}
        {picker && (
          <div className="bk-tray" role="dialog" aria-label={picker === "date" ? "Choose a day" : "Choose a time"} data-testid={`picker-${picker}`}>
            <button type="button" className="bk-tray-scrim" onClick={() => setPicker(null)} aria-label="Close" tabIndex={-1} />
            <div className="bk-tray-panel">
              <div className="bk-tray-head">
                <p className="bk-tray-title">{picker === "date" ? "Choose a day" : values.date ? `Choose a time for ${dayLabel}` : "Choose a time"}</p>
                <button type="button" className="bk-tray-close" onClick={() => setPicker(null)} aria-label="Close">
                  <IconClose size={16} />
                </button>
              </div>
              {picker === "date" ? (
                <ul className="bk-chips" data-testid="day-chips">
                  {days.map((day) => (
                    <li key={day.iso}>
                      <button type="button" className="bk-chip" aria-pressed={values.date === day.iso} disabled={day.disabled} onClick={() => chooseDate(day.iso)} data-day={day.iso}>
                        {day.label}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                groups.map((group) => (
                  <div key={group.label} className="bk-slot-group">
                    <p className="bk-slot-label">{group.label}</p>
                    <ul className="bk-chips" data-testid={`slots-${group.label.toLowerCase()}`}>
                      {group.slots.map((slot) => (
                        <li key={slot.time}>
                          <button type="button" className="bk-chip" aria-pressed={values.time === slot.time} disabled={slot.disabled} onClick={() => chooseTime(slot.time)} data-slot={slot.time}>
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

        {/* a bigger group: a function fits better */}
        {overflow ? (
          <div className="bk-suggest" role="status" id={`${uid}-overflow`} data-testid="suggest-function">
            <p>
              <b>Tables seat up to {MAX_GUESTS}.</b> Let&rsquo;s make it a function.
            </p>
            <button type="button" className="pill pill-ink" onClick={() => goToBookTab("function")} data-testid="suggest-switch">
              Switch to Function <IconArrowRight size={16} />
            </button>
          </div>
        ) : (
          guests >= TABLE_GUESTS.suggestFrom &&
          !tipClosed && (
            <div className="bk-suggest" data-testid="suggest-function">
              <p>
                <b>Bigger group or a celebration?</b> A function gets you the long table and a set menu.
              </p>
              <button type="button" className="pill pill-ghost" onClick={() => goToBookTab("function")} data-testid="suggest-switch">
                Make it a function <IconArrowRight size={16} />
              </button>
              <button type="button" className="bk-suggest-close" onClick={closeTip} aria-label="Dismiss the suggestion" data-testid="suggest-close">
                <IconClose size={16} />
              </button>
            </div>
          )
        )}

        <div className="bk-errors">
          {error("guests")}
          {error("date")}
          {error("time")}
          {error("name")}
        </div>

        <div className="bk-fields">
          <div className="bk-field">
            <label htmlFor={`${uid}-phone`}>Phone</label>
            <input
              id={`${uid}-phone`}
              name="phone"
              data-field="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="04xx xxx xxx"
              value={values.phone}
              onChange={(event) => update("phone", event.target.value)}
              aria-invalid={errors.phone ? true : undefined}
              aria-describedby={describe("phone")}
              required
            />
            {error("phone")}
          </div>
          <div className="bk-field">
            <label htmlFor={`${uid}-email`}>
              Email <span>(optional)</span>
            </label>
            <input
              id={`${uid}-email`}
              name="email"
              data-field="email"
              type="email"
              autoComplete="email"
              value={values.email}
              onChange={(event) => update("email", event.target.value)}
              aria-invalid={errors.email ? true : undefined}
              aria-describedby={describe("email")}
            />
            {error("email")}
          </div>
          <div className="bk-field bk-field--wide">
            <label htmlFor={`${uid}-notes`}>
              Anything we should know? <span>(optional)</span>
            </label>
            <input
              id={`${uid}-notes`}
              name="notes"
              data-field="notes"
              value={values.notes}
              onChange={(event) => update("notes", event.target.value)}
              placeholder="High chair, outdoor table, allergies…"
              maxLength={MAX_NOTES + 50}
              aria-invalid={errors.notes ? true : undefined}
              aria-describedby={describe("notes")}
            />
            {error("notes")}
          </div>
        </div>

        <div className="bk-submit">
          <button type="submit" className="pill pill-ink bk-submit-btn" disabled={sending} aria-busy={sending} data-testid="booking-submit">
            {sending ? "Sending…" : "Reserve this table"}
          </button>
          {failed && (
            <p className="bk-error" role="alert" data-testid="booking-error">
              {failed}
            </p>
          )}
          <p className="pg-quiet">{live ? "The café calls to confirm every table." : "Demo form: nothing is sent."}</p>
        </div>
      </form>
    </div>
  );
}
