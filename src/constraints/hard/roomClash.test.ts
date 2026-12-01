import { describe, expect, it } from "vitest";
import type { Schedule, TimeSlot } from "../../model/types.ts";
import { changed, tinyProblem, tinyReference } from "../../testing/problem.ts";
import { roomClash } from "./roomClash.ts";

const { problem, schedule: fiveSlots } = tinyReference("fiveSlots");

/** Overlaps MWF 09:00-09:50 on Monday and Wednesday without being that slot. */
const mw930: TimeSlot = { id: "MW 09:30-10:45", group: "MWF50", days: ["M", "W"], start: 570, end: 645, primeTime: true };
const withMw930 = tinyProblem((input) => ({ ...input, timeSlots: [...input.timeSlots, mw930] }));

/** Sum of localCost over every placed section at its own value. */
const totalLocalCost = (schedule: Schedule) =>
  [...schedule].reduce((sum, [section, value]) => sum + roomClash.localCost(section, value, schedule, problem), 0);

describe("roomClash", () => {
  it("is a binary hard constraint", () => {
    expect([roomClash.id, roomClash.kind, roomClash.scope]).toEqual(["roomClash", "hard", "binary"]);
  });

  it.each(["fiveSlots", "fourSlots"] as const)("finds nothing wrong with the %s reference schedule", (name) => {
    const reference = tinyReference(name);
    expect(roomClash.check(reference.schedule, reference.problem)).toEqual([]);
  });

  it("reports two sections in the same room at the same time, naming both", () => {
    const broken = changed(fiveSlots, "ENG 202-01", { room: "Lab C" }); // ENG 110-01 is in Lab C at 09:00
    expect(roomClash.check(broken, problem)).toEqual([
      {
        constraint: "roomClash",
        kind: "hard",
        sections: ["ENG 110-01", "ENG 202-01"],
        cost: 1,
        message: "ENG 110-01 and ENG 202-01 are both in Lab C at MWF 09:00-09:50",
      },
    ]);
  });

  it("counts different slots that overlap", () => {
    const broken = changed(fiveSlots, "ENG 150-01", { slot: mw930.id }); // Hall A, like ENG 101-01 at 09:00
    expect(roomClash.check(broken, withMw930).map((v) => v.message)).toEqual([
      "ENG 101-01 and ENG 150-01 are both in Hall A at overlapping times (MWF 09:00-09:50, MW 09:30-10:45)",
    ]);
  });

  it("allows one room at different times", () => {
    // fiveSlots already uses Hall A at 09:00, 10:00, 11:00, 14:00 and 15:00.
    expect(roomClash.check(fiveSlots, problem)).toEqual([]);
  });

  describe("localCost", () => {
    it("counts the clashes the value would cause, ignoring the section's own entry", () => {
      const at = (room: string) => ({ slot: "MWF 09:00-09:50", room, instructor: "CHEN" });
      expect(roomClash.localCost("ENG 202-01", at("Lab C"), fiveSlots, problem)).toBe(1);
      expect(roomClash.localCost("ENG 202-01", at("Hall B"), fiveSlots, problem)).toBe(0); // where it already is
    });

    it("agrees with check(): a three-way clash is 3 pair violations, each counted for both sections", () => {
      const threeInLabC = changed(changed(fiveSlots, "ENG 202-01", { room: "Lab C" }), "ENG 101-01", { room: "Lab C" });
      const violations = roomClash.check(threeInLabC, problem);
      expect(violations).toHaveLength(3);
      const labC = { slot: "MWF 09:00-09:50", room: "Lab C", instructor: "ADAMS" };
      expect(roomClash.localCost("ENG 110-01", labC, threeInLabC, problem)).toBe(2);
      const checkTotal = violations.reduce((sum, v) => sum + v.cost * v.sections.length, 0);
      expect(totalLocalCost(threeInLabC)).toBe(checkTotal); // 6 = 3 violations x 2 sections
    });
  });
});
