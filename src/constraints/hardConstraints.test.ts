import { describe, expect, it } from "vitest";
import { HARD_CONSTRAINTS } from "./hardConstraints.ts";

describe("HARD_CONSTRAINTS", () => {
  it("lists all 11 hard constraints once each, in PLAN.md's table order", () => {
    expect(HARD_CONSTRAINTS.map((c) => c.id)).toEqual([
      "slotGroup",
      "roomCapacity",
      "roomFeatures",
      "roomRestriction",
      "instructorQualified",
      "instructorAvailable",
      "blackoutNever",
      "roomClash",
      "instructorClash",
      "conflictGroup",
      "instructorMaxLoad",
    ]);
  });

  it("holds only hard constraints", () => {
    expect(HARD_CONSTRAINTS.every((c) => c.kind === "hard")).toBe(true);
  });
});
