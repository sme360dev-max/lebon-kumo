import { describe, expect, it } from "vitest";
import { adelaideClock, formatClock, hoursLine, openStatus, weekHours } from "@/lib/hours";

// Adelaide is UTC+10:30 in summer (November) and UTC+9:30 in winter (June)
const at = (iso: string) => new Date(iso);

const daily = [{ days: "Monday – Sunday", open: "7:30am", close: "4:00pm" }];
const DAILY = weekHours(daily);

describe("opening hours, in Adelaide time", () => {
  it("formats clock times", () => {
    expect(formatClock("07:30")).toBe("7:30am");
    expect(formatClock("16:00")).toBe("4:00pm");
    expect(formatClock("12:00")).toBe("12:00pm");
  });

  it("reads the Adelaide wall clock whatever the visitor's zone", () => {
    const monday8am = at("2026-11-30T08:00:00+10:30");
    expect(adelaideClock(monday8am)).toEqual({ weekday: 0, minutes: 480, date: "2026-11-30" });
    // the same instant written in UTC
    expect(adelaideClock(at("2026-11-29T21:30:00Z"))).toEqual({ weekday: 0, minutes: 480, date: "2026-11-30" });
    // winter offset
    expect(adelaideClock(at("2026-06-07T07:00:00+09:30")).weekday).toBe(6);
  });

  it("is open from 7:30am until 4:00pm", () => {
    expect(openStatus(at("2026-11-30T08:00:00+10:30"), DAILY)).toEqual({ open: true, headline: "Open today", detail: "7:30am–4pm" });
    expect(openStatus(at("2026-11-30T07:30:00+10:30"), DAILY).open).toBe(true);
    expect(openStatus(at("2026-11-30T15:59:00+10:30"), DAILY).open).toBe(true);
  });

  it("is closed outside those hours and says when it opens", () => {
    expect(openStatus(at("2026-11-30T17:00:00+10:30"), DAILY)).toEqual({ open: false, headline: "Closed for today", detail: "opens 7:30am tomorrow" });
    expect(openStatus(at("2026-11-30T16:00:00+10:30"), DAILY).open).toBe(false);
    // before opening it is still "open today", just not trading yet
    expect(openStatus(at("2026-11-29T07:00:00+10:30"), DAILY)).toEqual({ open: false, headline: "Open today", detail: "7:30am–4pm" });
  });

  describe("with other hours on the weekend and a closed day", () => {
    const rows = [
      { days: "Tuesday – Friday", open: "7:30am", close: "4:00pm" },
      { days: "Saturday – Sunday", open: "8:00am", close: "12:30pm" },
    ];
    const week = weekHours(rows);

    it("reads the rows as seven days", () => {
      expect(week[0]).toBeNull();
      expect(week[1]).toEqual({ opens: "07:30", closes: "16:00" });
      expect(week[6]).toEqual({ opens: "08:00", closes: "12:30" });
    });
    it("follows the day", () => {
      expect(openStatus(at("2026-11-28T09:00:00+10:30"), week)).toEqual({ open: true, headline: "Open today", detail: "8am–12:30pm" });
      expect(openStatus(at("2026-11-29T13:00:00+10:30"), week)).toEqual({ open: false, headline: "Closed for today", detail: "opens 7:30am Tuesday" });
      expect(openStatus(at("2026-11-30T09:00:00+10:30"), week)).toEqual({ open: false, headline: "Closed today", detail: "opens 7:30am tomorrow" });
    });
    it("writes them on one line", () => {
      expect(hoursLine(rows)).toBe("Tue – Fri 7:30am – 4:00pm, Sat – Sun 8:00am – 12:30pm");
      expect(hoursLine(daily)).toBe("Open daily 7:30am – 4:00pm");
    });
  });
});
