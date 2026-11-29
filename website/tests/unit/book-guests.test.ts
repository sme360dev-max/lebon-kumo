import { describe, expect, it } from "vitest";
import { DELIVERY_QUEUE, FUNCTION_GUESTS, QUEUE } from "@/components/BookGuests";

// the stage is 1.6% larger than the frame on every side (and drifts 6px): what the frame shows, in canvas px
const FRAME = { left: 40, right: 2048 - 40, top: 30, bottom: 1365 };
const NEAR_CHAIRS = [529, 765, 1018, 1274, 1520];
const WALL_FLOOR = 918; // where the party room's floor meets the back wall

describe("function: the painted guests", () => {
  it("seated guests only on the near-row chairs (seen from behind), nearest the cake first", () => {
    const seats = FUNCTION_GUESTS.filter((g) => g.pose === "seat");
    expect(seats.map((g) => g.x)).toEqual([1018, 765, 1274, 529, 1520]);
    seats.forEach((g) => expect(NEAR_CHAIRS).toContain(g.x));
    // the seats come first, then everyone stands
    expect(FUNCTION_GUESTS.slice(0, 5).every((g) => g.pose === "seat")).toBe(true);
    expect(FUNCTION_GUESTS.slice(5).every((g) => g.pose === "stand")).toBe(true);
  });
  it("sixteen different people; a twin is never next to its first self", () => {
    const first = FUNCTION_GUESTS.slice(0, 16).map((g) => g.who);
    expect(new Set(first).size).toBe(first.length);
    FUNCTION_GUESTS.forEach((g, i) =>
      FUNCTION_GUESTS.forEach((h, j) => {
        if (j > i && g.who === h.who) expect(Math.hypot(g.x - h.x, g.y - h.y), `${g.who}`).toBeGreaterThan(500);
      }),
    );
  });
  it("standing feet on the floor; farther back, smaller", () => {
    const stands = FUNCTION_GUESTS.filter((g) => g.pose === "stand");
    stands.forEach((g) => expect(g.y).toBeGreaterThanOrEqual(WALL_FLOOR));
    const byDepth = [...stands].sort((a, b) => a.y - b.y);
    for (let i = 1; i < byDepth.length; i++) expect(byDepth[i].h).toBeGreaterThanOrEqual(byDepth[i - 1].h - 1);
  });
  it("nobody is cut by the frame", () => {
    FUNCTION_GUESTS.forEach((g) => {
      expect(g.left, g.id).toBeGreaterThanOrEqual(FRAME.left);
      expect(g.left + g.w, g.id).toBeLessThanOrEqual(FRAME.right);
      expect(g.top, g.id).toBeGreaterThanOrEqual(FRAME.top);
      expect(g.top + g.h, g.id).toBeLessThanOrEqual(FRAME.bottom);
    });
  });
});

describe("catering: the queue", () => {
  for (const [name, queue] of [
    ["pick-up", QUEUE],
    ["delivery", DELIVERY_QUEUE],
  ] as const) {
    it(`${name}: 8 people, side on, each a step further back (right, higher, smaller), the one in front over the one behind`, () => {
      expect(queue).toHaveLength(8);
      expect(new Set(queue.map((g) => g.who)).size).toBe(8);
      queue.forEach((g) => expect(g.pose).toBe("queue"));
      for (let i = 1; i < queue.length; i++) {
        expect(queue[i].x).toBeGreaterThan(queue[i - 1].x);
        expect(queue[i].y).toBeLessThan(queue[i - 1].y);
        expect(queue[i].h).toBeLessThan(queue[i - 1].h);
        expect(queue[i].z).toBeLessThan(queue[i - 1].z);
      }
    });
  }
  it("only the last one may be cut by the frame", () => {
    QUEUE.slice(0, -1).forEach((g) => expect(g.left + g.w, g.id).toBeLessThanOrEqual(FRAME.right));
    DELIVERY_QUEUE.forEach((g) => expect(g.left + g.w, g.id).toBeLessThanOrEqual(FRAME.right));
  });
});
