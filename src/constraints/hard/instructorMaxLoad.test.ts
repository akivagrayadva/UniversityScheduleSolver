import { describe, expect, it } from "vitest";
import type { Schedule } from "../../model/types.ts";
import { changed, tinyProblem, tinyReference } from "../../testing/problem.ts";
import { instructorMaxLoad } from "./instructorMaxLoad.ts";

const { problem, schedule: fiveSlots } = tinyReference("fiveSlots");

/** fiveSlots with ENG 302-01 given to DIAZ, who already has ENG 301-01 and ENG 350-01 (max 2). */
const diazThree = changed(fiveSlots, "ENG 302-01", { instructor: "DIAZ" });

describe("instructorMaxLoad", () => {
  it("is a global hard constraint", () => {
    expect([instructorMaxLoad.id, instructorMaxLoad.kind, instructorMaxLoad.scope]).toEqual([
      "instructorMaxLoad", "hard", "global",
    ]);
  });

  it.each(["fiveSlots", "fourSlots"] as const)("finds nothing wrong with the %s reference schedule", (name) => {
    // Both have several instructors at exactly their limit of 2.
    const reference = tinyReference(name);
    expect(instructorMaxLoad.check(reference.schedule, reference.problem)).toEqual([]);
  });

  it("reports an instructor over their limit, naming all their sections", () => {
    expect(instructorMaxLoad.check(diazThree, problem)).toEqual([
      {
        constraint: "instructorMaxLoad",
        kind: "hard",
        sections: ["ENG 301-01", "ENG 302-01", "ENG 350-01"],
        cost: 1,
        message: "DIAZ teaches 3 sections (ENG 301-01, ENG 302-01, ENG 350-01), but can take at most 2",
      },
    ]);
  });

  it("costs the number of sections over the limit", () => {
    // BAKER already has ENG 101-01 and ENG 150-01.
    const bakerFour = changed(changed(fiveSlots, "ENG 201-01", { instructor: "BAKER" }), "ENG 202-01", { instructor: "BAKER" });
    expect(instructorMaxLoad.check(bakerFour, problem).map((v) => v.cost)).toEqual([2]);
  });

  it("treats a maxSections of 0 as teaching nothing this term", () => {
    const adamsOff = tinyProblem((input) => ({
      ...input,
      instructors: input.instructors.map((i) => (i.id === "ADAMS" ? { ...i, maxSections: 0 } : i)),
    }));
    expect(instructorMaxLoad.check(fiveSlots, adamsOff).map((v) => v.message)).toEqual([
      "ADAMS teaches 1 section (ENG 110-01), but can take at most 0",
    ]);
  });

  describe("localCost", () => {
    it("is how far over the limit the instructor would be, ignoring the section's own entry", () => {
      const at = (instructor: string) => ({ slot: "MWF 11:00-11:50", room: "Lab C", instructor });
      expect(instructorMaxLoad.localCost("ENG 302-01", at("DIAZ"), fiveSlots, problem)).toBe(1); // 301, 350, + this
      expect(instructorMaxLoad.localCost("ENG 302-01", at("FOX"), fiveSlots, problem)).toBe(0); // its own entry
      expect(instructorMaxLoad.localCost("ENG 301-01", { ...at("DIAZ"), room: "Hall B" }, fiveSlots, problem)).toBe(0);
    });

    it("agrees with check(): 1 over with 3 sections is 3 = cost 1 x 3 sections named", () => {
      const total = (schedule: Schedule) =>
        [...schedule].reduce((sum, [s, value]) => sum + instructorMaxLoad.localCost(s, value, schedule, problem), 0);
      const checkTotal = instructorMaxLoad
        .check(diazThree, problem)
        .reduce((sum, v) => sum + v.cost * v.sections.length, 0);
      expect(total(diazThree)).toBe(3);
      expect(checkTotal).toBe(3);
    });
  });
});
