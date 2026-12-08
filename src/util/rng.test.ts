import { describe, expect, it } from "vitest";
import { createRng } from "./rng.ts";

describe("createRng", () => {
  it("is deterministic for the same seed", () => {
    const a = createRng(42);
    const b = createRng(42);
    const seqA = Array.from({ length: 10 }, () => a.next());
    const seqB = Array.from({ length: 10 }, () => b.next());
    expect(seqA).toEqual(seqB);
  });

  it("differs for different seeds", () => {
    expect(createRng(1).next()).not.toEqual(createRng(2).next());
  });

  it("stays in range", () => {
    const rng = createRng(7);
    for (let i = 0; i < 1000; i++) {
      const x = rng.next();
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
      const n = rng.int(5);
      expect(Number.isInteger(n) && n >= 0 && n < 5).toBe(true);
    }
  });

  it("picks an element from a non-empty array", () => {
    const items = ["a", "b", "c"];
    const rng = createRng(3);
    for (let i = 0; i < 50; i++) {
      expect(items).toContain(rng.pick(items));
    }
  });

  it("refuses to pick from an empty array", () => {
    expect(() => createRng(1).pick([])).toThrow();
  });
});

describe("shuffle", () => {
  const items = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

  it("gives the same order for the same seed", () => {
    expect(createRng(42).shuffle(items)).toEqual(createRng(42).shuffle(items));
  });

  it("gives a different order for a different seed", () => {
    expect(createRng(1).shuffle(items)).not.toEqual(createRng(2).shuffle(items));
  });

  it("returns the same items in a new array, leaving the input alone", () => {
    const shuffled = createRng(7).shuffle(items);
    expect(shuffled).not.toBe(items);
    expect([...shuffled].sort((a, b) => a - b)).toEqual(items);
    expect(items).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it("handles empty and one-item arrays", () => {
    expect(createRng(1).shuffle([])).toEqual([]);
    expect(createRng(1).shuffle(["only"])).toEqual(["only"]);
  });

  it("makes every order about equally likely (no Fisher-Yates bias)", () => {
    // 6 orders of [a, b, c], 6000 shuffles: each should come up about 1000
    // times. The classic bug (picking from the whole array every step)
    // still gives valid orders, but some about 1.5 times as often as others.
    const rng = createRng(2026);
    const seen = new Map<string, number>();
    for (let i = 0; i < 6000; i++) {
      const order = rng.shuffle(["a", "b", "c"]).join("");
      seen.set(order, (seen.get(order) ?? 0) + 1);
    }
    expect(seen.size).toBe(6);
    for (const count of seen.values()) {
      expect(count).toBeGreaterThan(900);
      expect(count).toBeLessThan(1100);
    }
  });
});
