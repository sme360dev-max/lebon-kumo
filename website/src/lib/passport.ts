/**
 * Le Bon Passport rules: pure functions.
 *   • one purchase = one stamp
 *   • 8 stamps = one free coffee
 *   • redeeming the coffee resets the card to zero
 * A full card stays full (extra purchases don't spill over) until it is redeemed.
 */

export const STAMPS_FOR_REWARD = 8;

export type Passport = {
  stamps: number;
  /** Lifetime count of free coffees redeemed. */
  redeemed: number;
};

export const emptyPassport: Passport = { stamps: 0, redeemed: 0 };

export function addStamp(passport: Passport, target = STAMPS_FOR_REWARD): Passport {
  if (passport.stamps >= target) return passport;
  return { ...passport, stamps: passport.stamps + 1 };
}

export function canRedeem(passport: Passport, target = STAMPS_FOR_REWARD): boolean {
  return passport.stamps >= target;
}

export function redeem(passport: Passport, target = STAMPS_FOR_REWARD): Passport {
  if (!canRedeem(passport, target)) return passport;
  return { stamps: 0, redeemed: passport.redeemed + 1 };
}

export function stampsRemaining(passport: Passport, target = STAMPS_FOR_REWARD): number {
  return Math.max(0, target - passport.stamps);
}

export function sanitizePassport(value: unknown, target = STAMPS_FOR_REWARD): Passport {
  if (typeof value !== "object" || value === null) return emptyPassport;
  const { stamps, redeemed } = value as { stamps?: unknown; redeemed?: unknown };
  const whole = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0);
  return { stamps: Math.min(target, whole(stamps)), redeemed: whole(redeemed) };
}

/** Demo tool only: take the last stamp back off (never below zero). */
export function removeStamp(passport: Passport): Passport {
  if (passport.stamps <= 0) return passport;
  return { ...passport, stamps: passport.stamps - 1 };
}

/** What a stamp records: the item bought and the day (YYYY-MM-DD). */
export type StampEntry = { item: string; date: string };

/** Keep the stamp log in step with the count: trim extras, fill gaps with a default entry. */
export function alignStampLog(log: StampEntry[], stamps: number, fallback: (index: number) => StampEntry): StampEntry[] {
  return Array.from({ length: stamps }, (_, i) => log[i] ?? fallback(i));
}

/** The machine-readable line of the identity page: "P<LEBON<<RIMA<HADDAD<<<<…" (30 characters). */
export function mrzLine(name: string, length = 30): string {
  const clean = name
    .normalize("NFKD")
    .toUpperCase()
    .replace(/[^A-Z ]/g, "")
    .trim()
    .replace(/ +/g, "<");
  return `P<LEBON<<${clean}`.padEnd(length, "<").slice(0, length);
}

/** A passport number that looks the part: LB-DDMM-NNNN (day and month of issue, four digits from the name). */
export function passportNumber(name: string, issued: string): string {
  const [, month = "00", day = "00"] = issued.split("-");
  let hash = 427;
  for (const char of name.trim().toLowerCase()) hash = (hash * 31 + char.charCodeAt(0)) % 10000;
  return `LB-${day}${month}-${String(hash).padStart(4, "0")}`;
}

/**
 * The identity page's two machine-readable lines (the /login booklet):
 *   P<LEBON<<SURNAME<<GIVEN<<<<…   and   MEMBERNO<AUS<<<<…
 * Uppercase ASCII only, each padded with "<" to the same fixed width.
 */
export function mrzLines(name: string, memberNo: string, width = 32): [string, string] {
  const ascii = (text: string, keep: RegExp) => text.normalize("NFKD").toUpperCase().replace(keep, "").trim();
  const parts = ascii(name, /[^A-Z ]/g).split(/ +/).filter(Boolean);
  const surname = parts.length > 1 ? parts[parts.length - 1] : (parts[0] ?? "");
  const given = parts.length > 1 ? parts.slice(0, -1).join("<") : "";
  const pad = (line: string) => line.padEnd(width, "<").slice(0, width);
  return [pad(`P<LEBON<<${surname}${given ? `<<${given}` : ""}`), pad(`${ascii(memberNo, /[^A-Z0-9]/g)}<AUS`)];
}
