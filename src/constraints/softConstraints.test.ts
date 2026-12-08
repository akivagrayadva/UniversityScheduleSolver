import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../io/validateTerm.ts";
import { SOFT_CONSTRAINTS } from "./softConstraints.ts";

describe("SOFT_CONSTRAINTS", () => {
  it("lists all 6 soft constraints once each, in PLAN.md's table order", () => {
    expect(SOFT_CONSTRAINTS.map((c) => c.id)).toEqual([
      "primeTime",
      "blackoutAvoid",
      "instructorPreference",
      "roomFit",
      "sectionSpread",
      "takeTogetherOverlap",
    ]);
  });

  it("covers exactly the rules the Settings tab can weigh", () => {
    expect(SOFT_CONSTRAINTS.map((c) => c.id)).toEqual(Object.keys(DEFAULT_SETTINGS));
  });

  it("holds only soft constraints", () => {
    expect(SOFT_CONSTRAINTS.every((c) => c.kind === "soft")).toBe(true);
  });
});
