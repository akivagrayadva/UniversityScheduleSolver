import { describe, expect, it } from "vitest";
import type { Problem, Schedule } from "../../model/types.ts";
import { tinyProblem } from "../../testing/problem.ts";
import { mustGet } from "../../util/maps.ts";
import { takeTogetherOverlap } from "./takeTogetherOverlap.ts";

const problem = tinyProblem();
const SLOTS = ["MWF 09:00-09:50", "MWF 10:00-10:50", "MWF 11:00-11:50", "MWF 14:00-14:50", "MWF 15:00-15:50"];

/**
 * A layout as eng-pathway.md writes it: "/" = same slot, ";" = next slot,
 * e.g. "101/110/150; 201/202". Rooms and instructors are arbitrary: this
 * rule only looks at times.
 */
function layout(text: string): Schedule {
  const schedule: Schedule = new Map();
  text.split(";").forEach((group, i) => {
    for (const course of group.trim().split("/")) {
      schedule.set(`ENG ${course}-01`, { slot: SLOTS[i], room: "Hall A", instructor: "ADAMS" });
    }
  });
  return schedule;
}

const total = (schedule: Schedule, p: Problem = problem) =>
  takeTogetherOverlap.check(schedule, p).reduce((sum, v) => sum + v.cost, 0);
const sumLocal = (schedule: Schedule, p: Problem = problem) =>
  [...schedule].reduce((sum, [section, value]) => sum + takeTogetherOverlap.localCost(section, value, schedule, p), 0);

describe("takeTogetherOverlap", () => {
  it("is a binary soft constraint", () => {
    expect([takeTogetherOverlap.id, takeTogetherOverlap.kind, takeTogetherOverlap.scope]).toEqual([
      "takeTogetherOverlap", "soft", "binary",
    ]);
  });

  it.each([
    ["5 slots", "101/110/150; 201/202; 301/302; 350; 401", 0],
    ["4 slots", "101/110/150/302; 201/202; 301/401; 350", 1],
    ["3 slots", "101/110/150/202; 201/301/302; 350/401", 3.5],
  ])("scores eng-pathway.md's optimal %s layout at exactly its minimum cost", (_name, text, cost) => {
    expect(total(layout(text))).toBe(cost);
  });

  it("names both sections, the time and the reason (the 4-slot layout's one overlap)", () => {
    expect(takeTogetherOverlap.check(layout("101/110/150/302; 201/202; 301/401; 350"), problem)).toEqual([
      {
        constraint: "takeTogetherOverlap",
        kind: "soft",
        sections: ["ENG 150-01", "ENG 302-01"],
        cost: 1,
        message:
          "ENG 150-01 and ENG 302-01 meet at MWF 09:00-09:50; students often take ENG 150 and ENG 302 together " +
          "(neither requires the other; depths 1 and 3)",
      },
    ]);
  });

  it("lets sequential and neutral pairs share a slot for free", () => {
    expect(total(layout("101/201/301/302/110"))).toBe(0); // a prerequisite chain, plus the island 110
  });

  it("charges each overlapping section pair weight / (sections of A x sections of B)", () => {
    // ENG 202 has three sections, one of them at ENG 350's time: 3 x 1/3 = 1.
    const threeOf202 = tinyProblem((input) => {
      const first = mustGet(new Map(input.sections.map((s) => [s.id, s])), "ENG 202-01");
      return { ...input, sections: [...input.sections, { ...first, id: "ENG 202-02" }, { ...first, id: "ENG 202-03" }] };
    });
    const schedule: Schedule = new Map([
      ["ENG 202-01", { slot: SLOTS[0], room: "Hall A", instructor: "CHEN" }],
      ["ENG 202-02", { slot: SLOTS[1], room: "Hall A", instructor: "CHEN" }],
      ["ENG 202-03", { slot: SLOTS[2], room: "Hall A", instructor: "FOX" }],
      ["ENG 350-01", { slot: SLOTS[0], room: "Hall B", instructor: "DIAZ" }],
    ]);
    expect(total(schedule, threeOf202)).toBe(1);
    expect(takeTogetherOverlap.localCost("ENG 350-01", mustGet(schedule, "ENG 350-01"), schedule, threeOf202)).toBe(1);
    expect(takeTogetherOverlap.localCost("ENG 202-02", mustGet(schedule, "ENG 202-02"), schedule, threeOf202)).toBe(0);
  });

  it.each([
    ["4 slots", "101/110/150/302; 201/202; 301/401; 350"],
    ["3 slots", "101/110/150/202; 201/301/302; 350/401"],
  ])("agrees with itself on the %s layout: localCost (tables) adds up to twice check() (from the input)", (_name, text) => {
    expect(sumLocal(layout(text))).toBeCloseTo(2 * total(layout(text)), 10);
  });
});
