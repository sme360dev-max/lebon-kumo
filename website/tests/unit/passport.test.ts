import { describe, expect, it } from "vitest";
import {
  STAMPS_FOR_REWARD,
  addStamp,
  canRedeem,
  emptyPassport,
  redeem,
  sanitizePassport,
  stampsRemaining,
  type Passport,
} from "@/lib/passport";
import { passportRules } from "@/lib/content";

const stampTimes = (passport: Passport, times: number) =>
  Array.from({ length: times }).reduce<Passport>((current) => addStamp(current), passport);

describe("Le Bon Passport rules", () => {
  it("needs eight stamps for a free coffee, as the content says", () => {
    expect(STAMPS_FOR_REWARD).toBe(8);
    expect(passportRules.stampsForReward).toBe(STAMPS_FOR_REWARD);
  });

  it("one purchase adds exactly one stamp", () => {
    const one = addStamp(emptyPassport);
    expect(one.stamps).toBe(1);
    expect(addStamp(one).stamps).toBe(2);
    expect(emptyPassport.stamps).toBe(0); // not mutated
  });

  it("cannot redeem before eight stamps", () => {
    const seven = stampTimes(emptyPassport, 7);
    expect(seven.stamps).toBe(7);
    expect(canRedeem(seven)).toBe(false);
    expect(redeem(seven)).toBe(seven);
    expect(stampsRemaining(seven)).toBe(1);
  });

  it("eight stamps unlock the free coffee", () => {
    const eight = stampTimes(emptyPassport, 8);
    expect(eight.stamps).toBe(8);
    expect(canRedeem(eight)).toBe(true);
    expect(stampsRemaining(eight)).toBe(0);
  });

  it("a full card stays at eight until it is redeemed", () => {
    const over = stampTimes(emptyPassport, 12);
    expect(over.stamps).toBe(8);
  });

  it("redeeming resets the card and counts the reward", () => {
    const eight = stampTimes(emptyPassport, 8);
    const after = redeem(eight);
    expect(after).toEqual({ stamps: 0, redeemed: 1 });
    expect(canRedeem(after)).toBe(false);
    const second = redeem(stampTimes(after, 8));
    expect(second).toEqual({ stamps: 0, redeemed: 2 });
  });

  it("cleans up whatever is found in storage", () => {
    expect(sanitizePassport(null)).toEqual(emptyPassport);
    expect(sanitizePassport("x")).toEqual(emptyPassport);
    expect(sanitizePassport({ stamps: 99, redeemed: 2 })).toEqual({ stamps: 8, redeemed: 2 });
    expect(sanitizePassport({ stamps: -4, redeemed: "many" })).toEqual({ stamps: 0, redeemed: 0 });
    expect(sanitizePassport({ stamps: 3.9 })).toEqual({ stamps: 3, redeemed: 0 });
  });
});

describe("the identity page's machine-readable lines", () => {
  it("surname first, uppercase ASCII, padded with < to a fixed width", async () => {
    const { mrzLines } = await import("@/lib/passport");
    const [one, two] = mrzLines("Rima El-Haddád", "LB-2811-0427");
    expect(one).toBe("P<LEBON<<ELHADDAD<<RIMA<<<<<<<<<");
    expect(two).toBe("LB28110427<AUS<<<<<<<<<<<<<<<<<<");
    expect(mrzLines("Nadia", "LB-0101-0001")[0]).toMatch(/^P<LEBON<<NADIA<+$/);
    expect(mrzLines("A very long name that keeps going on and on", "X").every((l) => l.length === 32)).toBe(true);
  });
});
