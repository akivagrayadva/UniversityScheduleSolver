import { describe, expect, it } from "vitest";
import tinyExpected from "../../samples/tiny.expected.json";
import { SOFT_CONSTRAINTS } from "../constraints/softConstraints.ts";
import { ewuInput, tinyInput } from "../testing/problem.ts";
import { batchRequest, OPTION_COUNT, PRIORITY_ROWS, readWholeNumber, reviewPairs, SEED } from "./review.ts";

/** A pair without its reason, as tiny.expected.json writes it. */
const classAndWeight = ({ a, b, class: pairClass, weight }: { a: string; b: string; class: string; weight: number }) => ({
  a,
  b,
  class: pairClass,
  weight,
});

describe("reviewPairs", () => {
  it("gives tiny's 36 pairs with the classes and weights worked out by hand", () => {
    const pairs = reviewPairs(tinyInput()).map(classAndWeight);
    expect(pairs).toHaveLength(36);
    expect(pairs).toEqual(expect.arrayContaining(tinyExpected.pairs.map(classAndWeight)));
  });

  it("puts the heaviest pairs first, ties in catalog order", () => {
    const pairs = reviewPairs(tinyInput());
    expect(pairs.slice(0, 4).map(({ a, b, weight }) => `${a} & ${b}: ${weight}`)).toEqual([
      "ENG 302 & ENG 401: 4",
      "ENG 202 & ENG 301: 3",
      "ENG 202 & ENG 350: 3",
      "ENG 301 & ENG 350: 3",
    ]);
    pairs.slice(1).forEach((pair, i) => expect(pair.weight).toBeLessThanOrEqual(pairs[i].weight));
    // The free pairs keep catalog order too: tiny's first course and its partners.
    expect(pairs.filter((pair) => pair.weight === 0)[0]).toMatchObject({ a: "ENG 101", b: "ENG 110" });
  });

  it("lists only pairs of courses offered this term: 903 for EWU fall 2025, not the catalogue's 13,530", () => {
    const input = ewuInput("fall-2025");
    const offered = new Set(input.sections.map((section) => section.course));
    const pairs = reviewPairs(input);
    expect(pairs).toHaveLength(903);
    for (const { a, b } of pairs) expect(offered.has(a) && offered.has(b), `${a} & ${b}`).toBe(true);
    const classes = new Map<string, number>();
    for (const pair of pairs) classes.set(pair.class, (classes.get(pair.class) ?? 0) + 1);
    expect(Object.fromEntries(classes)).toEqual({ explicit: 16, takeTogether: 590, sequential: 175, neutral: 122 });
  });
});

describe("PRIORITY_ROWS", () => {
  it("names every soft rule in plain language, in the checker's order", () => {
    expect(PRIORITY_ROWS.map((row) => row.id)).toEqual(SOFT_CONSTRAINTS.map((rule) => rule.id));
    const labels = PRIORITY_ROWS.map((row) => row.label);
    expect(new Set(labels).size).toBe(labels.length);
    for (const label of labels) expect(label).not.toBe("");
  });
});

describe("readWholeNumber", () => {
  it.each([
    ["3", 1, 10, 3],
    [" 10 ", 1, 10, 10],
    ["1", 1, 10, 1],
    ["0", 0, 5, 0],
    ["0", 1, 10, null],
    ["11", 1, 10, null],
    ["2.5", 1, 10, null],
    ["-1", 0, 10, null],
    ["1e1", 1, 10, null],
    ["", 1, 10, null],
    ["three", 1, 10, null],
    ["99999999999999999999", 1, 10, null],
  ])("reads %j from %i to %i as %s", (text, min, max, expected) => {
    expect(readWholeNumber(text, min, max)).toBe(expected);
  });

  it("starts from defaults inside their own ranges", () => {
    for (const { min, max, initial } of [OPTION_COUNT, SEED]) {
      expect(readWholeNumber(String(initial), min, max)).toBe(initial);
    }
  });
});

describe("batchRequest", () => {
  it("sends the loaded input with the admin's priorities in place of the file's", () => {
    const input = tinyInput();
    const settings = { ...input.settings, primeTime: "High" as const };
    expect(batchRequest(input, settings, 5, 7)).toEqual({ input: { ...input, settings }, count: 5, seed: 7 });
  });

  it("leaves the loaded input alone, so going back to Review starts from the file again", () => {
    const input = tinyInput();
    batchRequest(input, { ...input.settings, primeTime: "High" }, 3, 1);
    expect(input.settings.primeTime).toBe("Off");
  });
});
