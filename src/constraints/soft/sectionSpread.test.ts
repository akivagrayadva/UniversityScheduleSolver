import { describe, expect, it } from "vitest";
import type { Schedule } from "../../model/types.ts";
import { ewuReference, tinyProblem, tinyReference } from "../../testing/problem.ts";
import { mustGet } from "../../util/maps.ts";
import { sectionSpread } from "./sectionSpread.ts";

// Tiny with a second ENG 201 section, and one extra slot that partly
// overlaps MWF 11:00 (on M and W, 11:30-11:50).
const problem = tinyProblem((input) => {
  const first = input.sections.find((s) => s.id === "ENG 201-01");
  if (!first) throw new Error("tiny should have ENG 201-01");
  return {
    ...input,
    sections: [...input.sections, { ...first, id: "ENG 201-02" }],
    timeSlots: [...input.timeSlots, { id: "MW 11:30-12:45", group: "MW75", days: ["M", "W"], start: 690, end: 765, primeTime: true }],
  };
});
const { schedule: fiveSlots } = tinyReference("fiveSlots"); // ENG 201-01 is at MWF 11:00 in Hall A
const withSecond201 = (slot: string): Schedule =>
  new Map(fiveSlots).set("ENG 201-02", { slot, room: "Hall B", instructor: "BAKER" });

describe("sectionSpread", () => {
  it("is a binary soft constraint", () => {
    expect([sectionSpread.id, sectionSpread.kind, sectionSpread.scope]).toEqual(["sectionSpread", "soft", "binary"]);
  });

  it("reports two sections of one course meeting at the same time", () => {
    expect(sectionSpread.check(withSecond201("MWF 11:00-11:50"), problem)).toEqual([
      {
        constraint: "sectionSpread",
        kind: "soft",
        sections: ["ENG 201-01", "ENG 201-02"],
        cost: 1,
        message: "ENG 201-01 and ENG 201-02 are both ENG 201 and meet at MWF 11:00-11:50",
      },
    ]);
  });

  it("says when slots only partly overlap", () => {
    const [violation] = sectionSpread.check(withSecond201("MW 11:30-12:45"), problem);
    expect(violation.message).toBe(
      "ENG 201-01 and ENG 201-02 are both ENG 201 and meet at overlapping times (MWF 11:00-11:50, MW 11:30-12:45)",
    );
  });

  it("finds nothing when the sections meet at different times, or when courses differ", () => {
    expect(sectionSpread.check(withSecond201("MWF 14:00-14:50"), problem)).toEqual([]);
    expect(sectionSpread.check(fiveSlots, problem)).toEqual([]); // 201, 301 and 302 share 11:00: different courses
  });

  it("charges each of the two sections 1, so the agreement rule holds (1 x 2 = 1 + 1)", () => {
    const schedule = withSecond201("MWF 11:00-11:50");
    const local = (section: string) => sectionSpread.localCost(section, mustGet(schedule, section), schedule, problem);
    expect([local("ENG 201-01"), local("ENG 201-02"), local("ENG 301-01")]).toEqual([1, 1, 0]);
  });

  it.each(["fall-2025", "winter-2026", "spring-2026"] as const)(
    "finds nothing in the real ewu-%s timetable: the department never stacks one course's sections",
    (term) => {
      const { problem: ewu, schedule } = ewuReference(term);
      expect(sectionSpread.check(schedule, ewu)).toEqual([]);
    },
  );
});
