/**
 * Booking request validation: pure functions.
 * The form only collects a request; the café confirms by phone. Nothing is sent
 * anywhere in this demo.
 */

export type BookingInput = {
  name: string;
  phone: string;
  email: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM (24h)
  guests: string;
  notes: string;
};

export type BookingField = keyof BookingInput;
export type BookingErrors = Partial<Record<BookingField, string>>;

export type Booking = {
  name: string;
  phone: string;
  email: string;
  date: string;
  time: string;
  guests: number;
  notes: string;
};

/** a table seats up to 8; past that, a function (9-40) */
export const MAX_GUESTS = 8;
export const MAX_DAYS_AHEAD = 60;
export const MAX_NOTES = 300;
/** First and last table times, inside the 7:30am – 4:00pm trading hours. */
export const FIRST_SEATING = "07:30";
export const LAST_SEATING = "15:00";

export function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + days);
  return next;
}

function parseIsoDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const [, y, m, d] = match.map(Number);
  const date = new Date(y, m - 1, d);
  // Reject impossible dates such as 2026-02-31 (JS would roll them over).
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return null;
  return date;
}

const minutesOf = (time: string) => {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};

/** Seating times offered by the form, every 30 minutes. */
export function seatingTimes(): string[] {
  const times: string[] = [];
  for (let t = minutesOf(FIRST_SEATING)!; t <= minutesOf(LAST_SEATING)!; t += 30) {
    times.push(`${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`);
  }
  return times;
}

export function formatTime(time: string): string {
  const total = minutesOf(time);
  if (total === null) return time;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")}${h < 12 ? "am" : "pm"}`;
}

export function normalisePhone(phone: string): string {
  return phone.replace(/[\s().-]/g, "").replace(/^\+61/, "0");
}

export function validateBooking(
  input: BookingInput,
  now: Date = new Date(),
): { ok: true; booking: Booking } | { ok: false; errors: BookingErrors } {
  const errors: BookingErrors = {};

  const name = input.name.trim();
  if (name.length < 2) errors.name = "Please tell us your name.";
  else if (name.length > 60) errors.name = "That name is a little long: 60 characters at most.";

  const phone = normalisePhone(input.phone.trim());
  if (!phone) errors.phone = "We need a phone number to confirm your table.";
  else if (!/^0[2-478]\d{8}$/.test(phone)) errors.phone = "Enter an Australian number, e.g. 0412 345 678.";

  const email = input.email.trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errors.email = "That email doesn't look right.";

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const date = parseIsoDate(input.date);
  if (!input.date) errors.date = "Pick a date.";
  else if (!date) errors.date = "That isn't a valid date.";
  else if (date < today) errors.date = "That date has already passed.";
  else if (date > addDays(today, MAX_DAYS_AHEAD)) errors.date = `We take bookings up to ${MAX_DAYS_AHEAD} days ahead.`;

  const time = minutesOf(input.time);
  if (!input.time) errors.time = "Pick a time.";
  else if (time === null) errors.time = "That isn't a valid time.";
  else if (time < minutesOf(FIRST_SEATING)! || time > minutesOf(LAST_SEATING)!) {
    errors.time = `Tables are available ${formatTime(FIRST_SEATING)} to ${formatTime(LAST_SEATING)}.`;
  } else if (date && !errors.date && date.getTime() === today.getTime()) {
    if (time <= now.getHours() * 60 + now.getMinutes()) errors.time = "That time has already passed today.";
  }

  const guests = Number(input.guests);
  if (!input.guests.trim()) errors.guests = "How many guests?";
  else if (!Number.isInteger(guests) || guests < 1) errors.guests = "Enter a whole number of guests.";
  else if (guests > MAX_GUESTS) errors.guests = `Tables seat up to ${MAX_GUESTS}. For more, book a function.`;

  const notes = input.notes.trim();
  if (notes.length > MAX_NOTES) errors.notes = `Keep notes under ${MAX_NOTES} characters.`;

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, booking: { name, phone, email, date: input.date, time: input.time, guests, notes } };
}

/* ───────────── the sentence form: day chips, time slots, calendar file ───────────── */

const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-11-28" → "Sat 28 Nov" */
export function shortDate(iso: string): string {
  const date = parseIsoDate(iso);
  return date ? `${WEEKDAY[date.getDay()]} ${date.getDate()} ${MONTH[date.getMonth()]}` : iso;
}

export type SlotChoice = { time: string; label: string; disabled: boolean };
export type SlotGroup = { label: "Morning" | "Midday"; slots: SlotChoice[] };

/**
 * Seating times for a day, grouped Morning (before noon) and Midday. The last
 * seating is an hour before close; on today's date, times already gone are disabled.
 */
export function slotGroups(dateIso: string, now: Date = new Date()): SlotGroup[] {
  const isToday = dateIso === toIsoDate(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const slots = seatingTimes().map((time) => ({ time, label: formatTime(time), disabled: isToday && minutesOf(time)! <= nowMinutes }));
  return [
    { label: "Morning", slots: slots.filter((slot) => minutesOf(slot.time)! < 12 * 60) },
    { label: "Midday", slots: slots.filter((slot) => minutesOf(slot.time)! >= 12 * 60) },
  ];
}

export type DayChoice = { iso: string; label: string; disabled: boolean };

/**
 * The next `count` days as chips: "Today", "Tomorrow", then "Sat 29". A day
 * is disabled when the café is closed (`isOpen`, weekday 0 = Monday) or when it has
 * no seating left: today, after the last seating.
 */
export function bookingDays(now: Date = new Date(), count = 14, isOpen: (weekday: number) => boolean = () => true): DayChoice[] {
  return Array.from({ length: count }, (_, i) => {
    const date = addDays(now, i);
    const iso = toIsoDate(date);
    const label = i === 0 ? "Today" : i === 1 ? "Tomorrow" : `${WEEKDAY[date.getDay()]} ${date.getDate()}`;
    const disabled = !isOpen((date.getDay() + 6) % 7) || slotGroups(iso, now).every((group) => group.slots.every((slot) => slot.disabled));
    return { iso, label, disabled };
  });
}

const BACKSLASH = String.fromCharCode(92);
/** RFC 5545 text escaping: backslash, comma, semicolon and line breaks. */
const icsEscape = (text: string) =>
  text
    .split(BACKSLASH)
    .join(BACKSLASH + BACKSLASH)
    .replace(/[,;]/g, (char) => BACKSLASH + char)
    .replace(/\r?\n/g, `${BACKSLASH}n`);

/** A one-hour calendar entry for a booking request, in Adelaide time (RFC 5545). */
export function bookingIcs(booking: Booking, reference: string, place: { name: string; address: string; phone: string }, stamp: Date = new Date()): string {
  const day = booking.date.replace(/-/g, "");
  const start = minutesOf(booking.time) ?? 0;
  const clock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}${String(minutes % 60).padStart(2, "0")}00`;
  const utc = stamp.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Le Bon Coffee House & Bar//Table request//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${reference}@lebon.example`,
    `DTSTAMP:${utc}`,
    `DTSTART;TZID=Australia/Adelaide:${day}T${clock(start)}`,
    `DTEND;TZID=Australia/Adelaide:${day}T${clock(start + 60)}`,
    `SUMMARY:${icsEscape(`Table for ${booking.guests} at ${place.name} (to be confirmed)`)}`,
    `LOCATION:${icsEscape(place.address)}`,
    `DESCRIPTION:${icsEscape(`Requested under the name ${booking.name}. The café will call to confirm. Phone ${place.phone}.`)}`,
    "STATUS:TENTATIVE",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
