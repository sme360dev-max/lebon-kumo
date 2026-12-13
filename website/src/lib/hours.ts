/**
 * Opening hours in the café's own time zone: pure functions.
 * The hours come from business.json (or the admin) as rows of days; `weekHours` turns them into one
 * entry a day, null when closed. "Now" is always read in Adelaide time, wherever the visitor is.
 */

export const TIME_ZONE = "Australia/Adelaide";
export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;

const toMinutes = (time: string) => {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
};

export type HoursRow = { days: string; open: string; close: string };
/** "07:30" to "16:00" */
export type DayHours = { opens: string; closes: string };
/** Monday first; null = closed that day */
export type Week = Array<DayHours | null>;

/** "7:30am" → "07:30" */
function fromClock(text: string): string {
  const m = /^(\d{1,2}):(\d{2})(am|pm)$/.exec(text);
  if (!m) throw new Error(`opening hours: "${text}" is not a time like 7:30am`);
  return `${String((Number(m[1]) % 12) + (m[3] === "pm" ? 12 : 0)).padStart(2, "0")}:${m[2]}`;
}

/** "Monday – Friday" rows → seven days */
export function weekHours(rows: HoursRow[]): Week {
  const week: Week = WEEKDAYS.map(() => null);
  for (const row of rows) {
    const [first, last = first] = row.days.split(" – ").map((day) => WEEKDAYS.indexOf(day as (typeof WEEKDAYS)[number]));
    if (first < 0 || last < 0) throw new Error(`opening hours: "${row.days}" is not a day or a range of days`);
    for (let n = 0; n <= (last - first + 7) % 7; n++) week[(first + n) % 7] = { opens: fromClock(row.open), closes: fromClock(row.close) };
  }
  return week;
}

/** "Open daily 7:30am – 4:00pm", or "Mon – Fri 7:30am – 4:00pm, Sat 8:00am – 2:00pm" */
export function hoursLine(rows: HoursRow[]): string {
  const week = weekHours(rows);
  const same = week.every((day) => day && day.opens === week[0]?.opens && day.closes === week[0].closes);
  if (same) return `Open daily ${rows[0].open} – ${rows[0].close}`;
  return rows.map((row) => `${row.days.split(" – ").map((day) => day.slice(0, 3)).join(" – ")} ${row.open} – ${row.close}`).join(", ");
}

/** "07:30" → "7:30am" */
export function formatClock(time: string): string {
  const total = toMinutes(time);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")}${h < 12 ? "am" : "pm"}`;
}

/** The wall clock in Adelaide for a given instant. weekday: 0 = Monday … 6 = Sunday. */
export function adelaideClock(now: Date): { weekday: number; minutes: number; date: string } {
  const parts = new Intl.DateTimeFormat("en-AU", {
    timeZone: TIME_ZONE,
    weekday: "long",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return {
    weekday: WEEKDAYS.indexOf(get("weekday") as (typeof WEEKDAYS)[number]),
    minutes: Number(get("hour")) * 60 + Number(get("minute")),
    date: `${get("year")}-${get("month")}-${get("day")}`,
  };
}

export type OpenStatus = {
  /** trading right now */
  open: boolean;
  /** "Open today" (until close), "Closed for today" (after close) or "Closed today" */
  headline: string;
  /** "7:30am–4pm", "opens 7:30am tomorrow" or "opens 8am Monday" */
  detail: string;
};

/** "07:30" → "7:30am", "16:00" → "4pm" (no ":00"), for compact hours. */
export function formatShort(time: string): string {
  return formatClock(time).replace(":00", "");
}

/** Plain-text status: no dot, no colour. */
export function openStatus(now: Date, week: Week): OpenStatus {
  const { weekday, minutes } = adelaideClock(now);
  const today = week[weekday];
  if (today && minutes < toMinutes(today.closes)) {
    return { open: minutes >= toMinutes(today.opens), headline: "Open today", detail: `${formatShort(today.opens)}–${formatShort(today.closes)}` };
  }
  const ahead = [1, 2, 3, 4, 5, 6, 7].find((n) => week[(weekday + n) % 7]);
  const next = ahead ? week[(weekday + ahead) % 7] : null;
  const detail = ahead && next ? `opens ${formatShort(next.opens)} ${ahead === 1 ? "tomorrow" : WEEKDAYS[(weekday + ahead) % 7]}` : "";
  return { open: false, headline: today ? "Closed for today" : "Closed today", detail };
}
/** How far through the trading day it is, 0 at opening to 1 at close (clamped). */
export function dayProgress(now: Date, opens: string, closes: string): number {
  const { minutes } = adelaideClock(now);
  return Math.max(0, Math.min(1, (minutes - toMinutes(opens)) / (toMinutes(closes) - toMinutes(opens))));
}
