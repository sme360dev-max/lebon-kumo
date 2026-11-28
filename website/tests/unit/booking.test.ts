import { describe, expect, it } from "vitest";
import {
  type BookingInput,
  FIRST_SEATING,
  LAST_SEATING,
  bookingDays,
  bookingIcs,
  shortDate,
  slotGroups,
  formatTime,
  normalisePhone,
  seatingTimes,
  toIsoDate,
  validateBooking,
} from "@/lib/booking";

// Thursday 26 November 2026, 10:15am
const now = new Date(2026, 10, 26, 10, 15);

const valid: BookingInput = {
  name: "Rima Haddad",
  phone: "0412 345 678",
  email: "",
  date: "2026-11-28",
  time: "09:30",
  guests: "4",
  notes: "",
};

const errorsFor = (patch: Partial<BookingInput>) => {
  const result = validateBooking({ ...valid, ...patch }, now);
  return result.ok ? {} : result.errors;
};

describe("booking validation", () => {
  it("accepts a complete request and normalises it", () => {
    const result = validateBooking({ ...valid, name: "  Rima Haddad ", phone: "+61 412 345 678", notes: " window seat " }, now);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.booking).toEqual({
      name: "Rima Haddad",
      phone: "0412345678",
      email: "",
      date: "2026-11-28",
      time: "09:30",
      guests: 4,
      notes: "window seat",
    });
  });

  it("reports every missing field at once", () => {
    const result = validateBooking({ name: "", phone: "", email: "", date: "", time: "", guests: "", notes: "" }, now);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(Object.keys(result.errors).sort()).toEqual(["date", "guests", "name", "phone", "time"]);
  });

  it("requires a real name", () => {
    expect(errorsFor({ name: " A " }).name).toBeDefined();
    expect(errorsFor({ name: "x".repeat(61) }).name).toBeDefined();
    expect(errorsFor({ name: "Jo" }).name).toBeUndefined();
  });

  it("requires an Australian phone number", () => {
    expect(errorsFor({ phone: "12345" }).phone).toBeDefined();
    expect(errorsFor({ phone: "0412 345 67" }).phone).toBeDefined();
    expect(errorsFor({ phone: "0112345678" }).phone).toBeDefined();
    expect(errorsFor({ phone: "(08) 8123 4567" }).phone).toBeUndefined();
    expect(errorsFor({ phone: "0451 111 440" }).phone).toBeUndefined();
    expect(normalisePhone("+61 451-111-440")).toBe("0451111440");
  });

  it("only checks email when one is given", () => {
    expect(errorsFor({ email: "" }).email).toBeUndefined();
    expect(errorsFor({ email: "rima@" }).email).toBeDefined();
    expect(errorsFor({ email: "rima@example.com" }).email).toBeUndefined();
  });

  it("rejects past, impossible and far-future dates", () => {
    expect(errorsFor({ date: "2026-11-25" }).date).toMatch(/passed/);
    expect(errorsFor({ date: "2026-02-31" }).date).toMatch(/valid/);
    expect(errorsFor({ date: "28/11/2026" }).date).toMatch(/valid/);
    expect(errorsFor({ date: "2027-03-01" }).date).toMatch(/60 days/);
    expect(errorsFor({ date: "2027-01-25" }).date).toBeUndefined(); // exactly 60 days ahead
    expect(errorsFor({ date: toIsoDate(now), time: "12:00" }).date).toBeUndefined();
  });

  it("keeps times inside seating hours", () => {
    expect(errorsFor({ time: "07:00" }).time).toBeDefined();
    expect(errorsFor({ time: "15:30" }).time).toBeDefined();
    expect(errorsFor({ time: "25:00" }).time).toMatch(/valid/);
    expect(errorsFor({ time: FIRST_SEATING }).time).toBeUndefined();
    expect(errorsFor({ time: LAST_SEATING }).time).toBeUndefined();
  });

  it("rejects a time earlier today", () => {
    expect(errorsFor({ date: "2026-11-26", time: "09:00" }).time).toMatch(/passed/);
    expect(errorsFor({ date: "2026-11-26", time: "10:15" }).time).toMatch(/passed/);
    expect(errorsFor({ date: "2026-11-26", time: "10:30" }).time).toBeUndefined();
  });

  it("limits party size", () => {
    expect(errorsFor({ guests: "0" }).guests).toBeDefined();
    expect(errorsFor({ guests: "2.5" }).guests).toBeDefined();
    expect(errorsFor({ guests: "abc" }).guests).toBeDefined();
    expect(errorsFor({ guests: "9" }).guests).toMatch(/up to 8.*function/);
    expect(errorsFor({ guests: "8" }).guests).toBeUndefined();
    expect(errorsFor({ guests: "1" }).guests).toBeUndefined();
  });

  it("limits the length of notes", () => {
    expect(errorsFor({ notes: "x".repeat(301) }).notes).toBeDefined();
    expect(errorsFor({ notes: "x".repeat(300) }).notes).toBeUndefined();
  });

  it("offers half-hour seatings from open to last table", () => {
    const times = seatingTimes();
    expect(times[0]).toBe("07:30");
    expect(times.at(-1)).toBe("15:00");
    expect(times).toHaveLength(16);
    expect(formatTime("07:30")).toBe("7:30am");
    expect(formatTime("12:00")).toBe("12:00pm");
    expect(formatTime("15:00")).toBe("3:00pm");
  });
});

describe("the sentence form's helpers", () => {
  it("offers the next 14 days as chips", () => {
    const days = bookingDays(now);
    expect(days).toHaveLength(14);
    expect(days.slice(0, 3).map((d) => d.label)).toEqual(["Today", "Tomorrow", "Sat 28"]);
    expect(days[0].iso).toBe("2026-11-26");
    expect(days.every((d) => !d.disabled)).toBe(true);
    expect(shortDate("2026-11-28")).toBe("Sat 28 Nov");
  });

  it("disables today once the last seating has gone", () => {
    const late = new Date(2026, 10, 26, 15, 30);
    const days = bookingDays(late);
    expect(days[0]).toMatchObject({ label: "Today", disabled: true });
    expect(days[1].disabled).toBe(false);
  });

  it("groups slots Morning / Midday and disables past ones today only", () => {
    const [morning, midday] = slotGroups("2026-11-26", now); // 10:15am
    expect(morning.label).toBe("Morning");
    expect(midday.label).toBe("Midday");
    expect(morning.slots[0]).toMatchObject({ time: "07:30", label: "7:30am", disabled: true });
    expect(morning.slots.find((s) => s.time === "10:00")?.disabled).toBe(true);
    expect(morning.slots.find((s) => s.time === "10:30")?.disabled).toBe(false);
    expect(midday.slots.at(-1)).toMatchObject({ time: LAST_SEATING, disabled: false });
    expect(midday.slots[0].time).toBe("12:00");
    expect(slotGroups("2026-11-27", now).flatMap((g) => g.slots).every((s) => !s.disabled)).toBe(true);
  });

  it("writes a calendar file in Adelaide time", () => {
    const result = validateBooking(valid, now);
    if (!result.ok) throw new Error("expected a valid booking");
    const ics = bookingIcs(result.booking, "LB-TEST", { name: "Le Bon", address: "Shop 29, Dernancourt", phone: "0451 111 440" }, new Date(Date.UTC(2026, 10, 26, 0, 0)));
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain(`DTSTART;TZID=Australia/Adelaide:20261128T${valid.time.replace(":", "")}00`);
    expect(ics).toContain("UID:LB-TEST@lebon.example");
    expect(ics).toContain(`LOCATION:Shop 29${String.fromCharCode(92)}, Dernancourt`);
    expect(ics).toContain("END:VCALENDAR");
    expect(ics.split("\r\n").length).toBeGreaterThan(10);
  });
});
