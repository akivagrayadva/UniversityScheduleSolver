import { describe, expect, it } from "vitest";
import { changed, tinyProblem, tinyReference } from "../../testing/problem.ts";
import { instructorPreference } from "./instructorPreference.ts";

// Only Fox has preferences in tiny: MWF 10:00 and MWF 11:00. Fox teaches
// ENG 302-01 at MWF 11:00 in the fiveSlots schedule.
const { problem, schedule: fiveSlots } = tinyReference("fiveSlots");

describe("instructorPreference", () => {
  it("is a unary soft constraint", () => {
    expect([instructorPreference.id, instructorPreference.kind, instructorPreference.scope]).toEqual([
      "instructorPreference", "soft", "unary",
    ]);
  });

  it("finds nothing when every instructor with preferences teaches in one (fiveSlots)", () => {
    expect(instructorPreference.check(fiveSlots, problem)).toEqual([]);
  });

  it("reports a section taught outside the instructor's preferred slots", () => {
    const moved = changed(fiveSlots, "ENG 302-01", { slot: "MWF 14:00-14:50" });
    expect(instructorPreference.check(moved, problem)).toEqual([
      {
        constraint: "instructorPreference",
        kind: "soft",
        sections: ["ENG 302-01"],
        cost: 1,
        message: "FOX prefers MWF 10:00-10:50 or MWF 11:00-11:50, but teaches ENG 302-01 at MWF 14:00-14:50",
      },
    ]);
  });

  it("never penalizes an instructor with no preferences", () => {
    const anywhere = changed(fiveSlots, "ENG 401-01", { slot: "MWF 14:00-14:50" }); // Evans has none
    expect(instructorPreference.check(anywhere, problem)).toEqual([]);
  });

  it("counts only the exact preferred slot, not one that merely overlaps it", () => {
    // MW 11:00-12:15 overlaps Fox's MWF 11:00 but is a different slot.
    const withLongSlot = tinyProblem((input) => ({
      ...input,
      timeSlots: [...input.timeSlots, { id: "MW 11:00-12:15", group: "MW75", days: ["M", "W"], start: 660, end: 735, primeTime: true }],
    }));
    const value = { slot: "MW 11:00-12:15", room: "Lab C", instructor: "FOX" };
    expect(instructorPreference.localCost("ENG 302-01", value, fiveSlots, withLongSlot)).toBe(1);
  });
});
