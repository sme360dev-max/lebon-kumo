/**
 * Opening hours in the café's own time zone: pure functions.
 * Le Bon is open every day, 7:30am to 4:00pm (business.json, Instagram hours:
 * confirm with the venue). "Now" is always read in Adelaide time, wherever the
 * visitor is.
 */

export const TIME_ZONE = "Australia/Adelaide";
export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;

const toMinutes = (time: string) => {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
};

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
  /** "Open today" (until close) or "Closed for today" (after close) */
  headline: string;
  /** "7:30am–4pm" or "opens 7:30am tomorrow" */
  detail: string;
};

/** "07:30" → "7:30am", "16:00" → "4pm" (no ":00"), for compact hours. */
export function formatShort(time: string): string {
  return formatClock(time).replace(":00", "");
}

/** Plain-text status: no dot, no colour. Le Bon opens every day. */
export function openStatus(now: Date, opens: string, closes: string): OpenStatus {
  const { minutes } = adelaideClock(now);
  const open = minutes >= toMinutes(opens) && minutes < toMinutes(closes);
  if (minutes < toMinutes(closes)) {
    return { open, headline: "Open today", detail: `${formatShort(opens)}–${formatShort(closes)}` };
  }
  return { open: false, headline: "Closed for today", detail: `opens ${formatShort(opens)} tomorrow` };
}

/** How far through the trading day it is, 0 at opening to 1 at close (clamped). */
export function dayProgress(now: Date, opens: string, closes: string): number {
  const { minutes } = adelaideClock(now);
  return Math.max(0, Math.min(1, (minutes - toMinutes(opens)) / (toMinutes(closes) - toMinutes(opens))));
}
