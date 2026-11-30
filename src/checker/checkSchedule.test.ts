import { describe, expect, it } from "vitest";
import type { Schedule, SectionId } from "../model/types.ts";
import { changed, tinyReference } from "../testing/problem.ts";
import { checkSchedule } from "./checkSchedule.ts";

const { problem, schedule: fiveSlots } = tinyReference("fiveSlots");

/** A copy of `schedule` with some sections left unplaced. */
function without(schedule: Schedule, ...sections: SectionId[]): Schedule {
  const copy = new Map(schedule);
  for (const section of sections) copy.delete(section);
  return copy;
}

describe("checkSchedule", () => {
  it.each(["fiveSlots", "fourSlots"] as const)(
    "finds zero violations in the %s reference schedule (M1's done-when)",
    (name) => {
      const reference = tinyReference(name);
      expect(checkSchedule(reference.schedule, reference.problem)).toEqual([]);
    },
  );

  it("reports a section with no value as unscheduled", () => {
    expect(checkSchedule(without(fiveSlots, "ENG 350-01"), problem)).toEqual([
      {
        constraint: "unscheduled",
        kind: "hard",
        sections: ["ENG 350-01"],
        cost: 1,
        message: "ENG 350-01 has no time, room or instructor yet",
      },
    ]);
  });

  it("reports only unscheduled sections for an empty schedule, in Sections tab order", () => {
    const violations = checkSchedule(new Map(), problem);
    expect(violations.map((v) => v.constraint)).toEqual(Array(9).fill("unscheduled"));
    expect(violations.map((v) => v.sections[0])).toEqual(problem.input.sections.map((s) => s.id));
  });

  it("reports every problem in one pass: unscheduled first, then each rule in list order", () => {
    let broken = without(fiveSlots, "ENG 110-01");
    broken = changed(broken, "ENG 101-01", { slot: "MWF 14:00-14:50", room: "Hall B" }); // 60 students, 40 seats
    broken = changed(broken, "ENG 350-01", { slot: "MWF 12:00-12:50" }); // Common Hour
    expect(checkSchedule(broken, problem).map((v) => v.message)).toEqual([
      "ENG 110-01 has no time, room or instructor yet",
      "ENG 101-01 has 60 students, but Hall B seats 40",
      "ENG 350-01 is at MWF 12:00-12:50, which meets during Common Hour (W 12:00-13:30)",
    ]);
  });

  it("reports one change that breaks two rules under both", () => {
    // ENG 202-01 moved to 11:00 lands on ENG 301-01's room and ENG 201-01's instructor.
    const broken = changed(fiveSlots, "ENG 202-01", { slot: "MWF 11:00-11:50" });
    expect(checkSchedule(broken, problem).map((v) => [v.constraint, v.sections])).toEqual([
      ["roomClash", ["ENG 202-01", "ENG 301-01"]],
      ["instructorClash", ["ENG 201-01", "ENG 202-01"]],
    ]);
  });
});
