import { describe, expect, it } from "vitest";
import { GENERIC, sealKey, sealMonogram, sealPaths, sealSpec, sealSvg } from "@/lib/seal";

describe("the Le Bon Seal", () => {
  it("is deterministic: the same name always gives the same drawing", () => {
    expect(sealSvg("Rima Haddad")).toBe(sealSvg("Rima Haddad"));
    expect(sealSvg("  rima   HADDAD ")).toBe(sealSvg("Rima Haddad"));
    expect(sealSpec("Rima Haddad")).toEqual(sealSpec("Rima Haddad"));
  });

  it("uses the first and last name only (a middle name, accents and case change nothing)", () => {
    expect(sealKey("Rima Maria El-Haddad")).toBe("rima haddad");
    expect(sealKey("Zoë Müller")).toBe("zoe muller");
    expect(sealSpec("Rima Maria Haddad")).toEqual(sealSpec("Rima Haddad"));
    // the function takes a name and nothing else: there is no email or password to mix in
    expect(sealSpec.length).toBe(1);
    expect(sealSvg("Rima Haddad")).not.toContain("@");
  });

  it("keeps to the grammar: 2-4 rings, three styles (no daisy lobe), three turns, the initials", () => {
    const names = ["Rima Haddad", "Al Li", "Nadia", "Jean-Baptiste Emmanuel Zorg-Montgomery", "Zoë Müller", "Søren Ångström", "李 小龍", "Ольга Иванова", "Wael K.", "Bo", "Sam Lee", "Ana Diaz", "Tom Ng", "Jo Park", "Mia Wong", "Ali Khoury"];
    const styles = new Set<string>();
    for (const name of names) {
      const spec = sealSpec(name);
      expect([2, 3, 4]).toContain(spec.rings);
      expect(["khatam", "leaf", "lattice"]).toContain(spec.petal);
      expect([0, 11.25, 22.5]).toContain(spec.rotation);
      styles.add(spec.petal);
      const svg = sealSvg(name);
      expect(svg).not.toContain("NaN");
      expect(svg).toContain(`>${sealMonogram(name)}</text>`);
    }
    expect(styles.size).toBe(3);
    expect(sealMonogram("Rima El-Haddad")).toBe("RH");
    expect(sealMonogram("Nadia")).toBe("N");
    expect(sealMonogram("李 小龍")).toBe("李小");
  });

  it("is woven: the star is a broken band (over and under), with a dotted ring and a heavier medallion", () => {
    for (const name of ["Rima Haddad", "Zoë Müller", "Søren Ångström"]) {
      const paths = sealPaths(sealSpec(name));
      const star = paths.find((p) => p.id === "star")!;
      // a band of two lines, cut where it passes under: many separate strokes, not two closed outlines
      expect((star.d.match(/M/g) ?? []).length).toBeGreaterThan(20);
      expect(star.d).not.toContain("Z");
      expect(paths.find((p) => p.id === "dots")!.d.match(/M/g)!.length).toBe(60);
      expect(paths.find((p) => p.id === "medallion")!.weight).toBeGreaterThan(1);
    }
    // the khatam is one band through all eight points: no inner layer
    const khatam = sealPaths({ rings: 3, petal: "khatam", rotation: 0, monogram: "" });
    expect(khatam.some((p) => p.id === "inner")).toBe(false);
  });

  it("no name: the generic seal, without a monogram", () => {
    expect(sealSpec("")).toEqual(GENERIC);
    expect(sealSpec("123 !!")).toEqual(GENERIC);
    expect(sealSvg("")).not.toContain("<text");
  });
});
