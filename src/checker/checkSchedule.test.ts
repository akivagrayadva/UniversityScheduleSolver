import { describe, expect, it } from "vitest";
import type { Schedule, SectionId } from "../model/types.ts";
import { changed, ewuReference, tinyReference } from "../testing/problem.ts";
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

  // A real department's published timetable must pass every hard rule, or
  // our model is missing something about how real schedules work.
  it.each(["fall-2025", "winter-2026", "spring-2026"] as const)("finds zero hard violations in the real ewu-%s timetable", (term) => {
    const reference = ewuReference(term);
    expect(checkSchedule(reference.schedule, reference.problem).map((v) => v.message)).toEqual([]);
  });

  it("catches a campus mix-up and a lab on its lecture's time in the real fall timetable", () => {
    // Proves the real data's campus features and lecture/lab conflict groups are live.
    const { problem: ewu, schedule: fall } = ewuReference("fall-2025");
    let broken = changed(fall, "CSCD 110-01", { room: "CAT 006" }); // a Cheney section in a free Spokane room
    broken = changed(broken, "CSCD 350L-01", { slot: "MWF 10:00-10:50" }); // the lab on its lecture's time
    expect(checkSchedule(broken, ewu).map((v) => `${v.constraint}: ${v.sections.join(", ")}`)).toEqual([
      "slotGroup: CSCD 350L-01", // a TR50 lab can't use an MWF50 slot
      "roomFeatures: CSCD 110-01",
      "instructorClash: CSCD 350-01, CSCD 350L-01", // both taught by I09
      "conflictGroup: CSCD 350-01, CSCD 350L-01",
    ]);
  });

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
