import { describe, expect, it } from "vitest";
import type { ConflictGroup, Problem } from "../../model/types.ts";
import { changed, tinyProblem, tinyReference } from "../../testing/problem.ts";
import { conflictGroup } from "./conflictGroup.ts";

const { schedule: fiveSlots } = tinyReference("fiveSlots");

/** tiny.json with conflict groups added (it has none). */
const withGroups = (...groups: ConflictGroup[]): Problem => tinyProblem((input) => ({ ...input, conflictGroups: groups }));
const lectureLab: ConflictGroup = { id: "Lecture+lab", sections: ["ENG 101-01", "ENG 110-01"] };

describe("conflictGroup", () => {
  it("is a binary hard constraint", () => {
    expect([conflictGroup.id, conflictGroup.kind, conflictGroup.scope]).toEqual(["conflictGroup", "hard", "binary"]);
  });

  it.each(["fiveSlots", "fourSlots"] as const)("finds nothing wrong with the %s reference schedule", (name) => {
    const reference = tinyReference(name);
    expect(conflictGroup.check(reference.schedule, reference.problem)).toEqual([]);
  });

  it("reports two sections of one group that meet at the same time", () => {
    // fiveSlots puts ENG 101-01 and ENG 110-01 both at MWF 09:00.
    expect(conflictGroup.check(fiveSlots, withGroups(lectureLab))).toEqual([
      {
        constraint: "conflictGroup",
        kind: "hard",
        sections: ["ENG 101-01", "ENG 110-01"],
        cost: 1,
        message: "ENG 101-01 and ENG 110-01 are in conflict group Lecture+lab but meet at MWF 09:00-09:50",
      },
    ]);
  });

  it("gives one violation for a pair in two groups, naming both", () => {
    const cohort: ConflictGroup = { id: "Cohort", sections: ["ENG 110-01", "ENG 101-01", "ENG 150-01"] };
    expect(conflictGroup.check(fiveSlots, withGroups(lectureLab, cohort)).map((v) => v.message)).toEqual([
      "ENG 101-01 and ENG 110-01 are in conflict groups Lecture+lab, Cohort but meet at MWF 09:00-09:50",
    ]);
  });

  it("allows a group's sections at different times", () => {
    const apart = changed(fiveSlots, "ENG 110-01", { slot: "MWF 14:00-14:50" });
    expect(conflictGroup.check(apart, withGroups(lectureLab))).toEqual([]);
  });

  it("has a localCost counting the clashes the value would cause", () => {
    const problem = withGroups(lectureLab);
    const at = (slot: string) => ({ slot, room: "Lab C", instructor: "ADAMS" });
    expect(conflictGroup.localCost("ENG 110-01", at("MWF 09:00-09:50"), fiveSlots, problem)).toBe(1);
    expect(conflictGroup.localCost("ENG 110-01", at("MWF 14:00-14:50"), fiveSlots, problem)).toBe(0);
  });
});
