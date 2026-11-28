import { describe, expect, it } from "vitest";
import { alignStampLog, emptyPassport, mrzLine, passportNumber, removeStamp } from "@/lib/passport";

describe("the passport booklet's helpers", () => {
  it("builds the machine-readable line from the name", () => {
    expect(mrzLine("Rima Haddad")).toBe("P<LEBON<<RIMA<HADDAD<<<<<<<<<<");
    expect(mrzLine("")).toBe("P<LEBON<<<<<<<<<<<<<<<<<<<<<<<");
    expect(mrzLine("  zoë   o'neil-smith 3rd ")).toBe("P<LEBON<<ZOE<ONEILSMITH<RD<<<<");
    expect(mrzLine("A very long name that will not fit on one line")).toHaveLength(30);
  });

  it("makes a passport number from the issue date and the name", () => {
    expect(passportNumber("", "2026-11-26")).toBe("LB-2611-0427");
    expect(passportNumber("Rima", "2026-11-26")).toMatch(/^LB-2611-\d{4}$/);
    expect(passportNumber("Rima", "2026-11-26")).toBe(passportNumber(" rima ", "2026-11-26"));
  });

  it("keeps the stamp log in step with the count", () => {
    const fallback = (i: number) => ({ item: `Item ${i}`, date: "2026-11-26" });
    const log = [{ item: "Iced Latte", date: "2026-11-25" }];
    expect(alignStampLog(log, 3, fallback)).toEqual([log[0], fallback(1), fallback(2)]);
    expect(alignStampLog([...log, ...log, ...log], 1, fallback)).toEqual([log[0]]);
    expect(alignStampLog(log, 0, fallback)).toEqual([]);
  });

  it("Undo (a demo tool) takes one stamp back and never goes below zero", () => {
    expect(removeStamp({ stamps: 3, redeemed: 1 })).toEqual({ stamps: 2, redeemed: 1 });
    expect(removeStamp(emptyPassport)).toBe(emptyPassport);
  });
});
