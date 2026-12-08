import { describe, expect, it } from "vitest";
import type { Problem, Schedule } from "../model/types.ts";
import { ewuReference, tinyProblem, tinyReference } from "../testing/problem.ts";
import { mustGet } from "../util/maps.ts";
import { createRng } from "../util/rng.ts";
import { pairSoftConstraint, unarySoftConstraint, type Constraint } from "./constraint.ts";
import { HARD_CONSTRAINTS } from "./hardConstraints.ts";
import { SOFT_CONSTRAINTS } from "./softConstraints.ts";

// The hard factories are tested through the 11 hard constraints. These two
// made-up soft rules test what soft rules add: a kind of "soft" and a cost
// other than 1. Tiny's fiveSlots schedule has ENG 101, 110 and 202 at 9:00,
// ENG 201, 301 and 302 at 11:00, and five sections in Hall A.
const { problem, schedule } = tinyReference("fiveSlots");

describe("unarySoftConstraint", () => {
  const hallA = unarySoftConstraint("roomFit", (section, value) =>
    value.room === "Hall A" ? { message: `${section.id} is in Hall A`, cost: 0.25 } : null,
  );

  it("reports a soft violation, with the rule's own cost, for each section that fails", () => {
    const violations = hallA.check(schedule, problem);
    expect(violations.map((v) => v.sections[0])).toEqual(["ENG 101-01", "ENG 150-01", "ENG 201-01", "ENG 350-01", "ENG 401-01"]);
    expect(violations[0]).toEqual({
      constraint: "roomFit",
      kind: "soft",
      sections: ["ENG 101-01"],
      cost: 0.25,
      message: "ENG 101-01 is in Hall A",
    });
  });

  it("gives that same cost as localCost, and 0 for a value that passes", () => {
    expect(hallA.localCost("ENG 101-01", { slot: "MWF 09:00-09:50", room: "Hall A", instructor: "BAKER" }, schedule, problem)).toBe(0.25);
    expect(hallA.localCost("ENG 101-01", { slot: "MWF 09:00-09:50", room: "Hall B", instructor: "BAKER" }, schedule, problem)).toBe(0);
  });

  it("is a soft, unary rule", () => {
    expect([hallA.kind, hallA.scope]).toEqual(["soft", "unary"]);
  });
});

describe("pairSoftConstraint", () => {
  const anyOverlap = pairSoftConstraint("sectionSpread", (a, b) => ({ message: `${a.section.id} meets with ${b.section.id}`, cost: 3 }));

  it("reports one soft violation per overlapping pair, naming both, with the rule's own cost", () => {
    const violations = anyOverlap.check(schedule, problem);
    expect(violations.map((v) => v.sections.join(" + "))).toEqual([
      "ENG 101-01 + ENG 110-01",
      "ENG 101-01 + ENG 202-01",
      "ENG 110-01 + ENG 202-01",
      "ENG 201-01 + ENG 301-01",
      "ENG 201-01 + ENG 302-01",
      "ENG 301-01 + ENG 302-01",
    ]);
    expect(violations.every((v) => v.kind === "soft" && v.cost === 3)).toBe(true);
  });

  it("charges each section the cost of every pair it is in, so the agreement rule holds", () => {
    const local = new Map([...schedule].map(([section, value]) => [section, anyOverlap.localCost(section, value, schedule, problem)]));
    expect(local.get("ENG 101-01")).toBe(6); // two partners at 9:00, 3 each
    expect(local.get("ENG 150-01")).toBe(0); // alone at 10:00
    // Agreement: sum of localCost = sum of (violation cost x sections named) = 6 x 3 x 2.
    const sumLocal = [...local.values()].reduce((sum, cost) => sum + cost, 0);
    const sumChecked = anyOverlap.check(schedule, problem).reduce((sum, v) => sum + v.cost * v.sections.length, 0);
    expect([sumLocal, sumChecked]).toEqual([36, 36]);
  });

  it("is a soft, binary rule", () => {
    expect([anyOverlap.kind, anyOverlap.scope]).toEqual(["soft", "binary"]);
  });
});

// ---- The agreement rule, for every constraint --------------------------------

const EVERY_RULE: readonly Constraint[] = [...HARD_CONSTRAINTS, ...SOFT_CONSTRAINTS];

/**
 * Tiny with something for every rule to find: plain tiny has one section per
 * course (sectionSpread never fires), no Avoid window, no restricted room
 * and no conflict group.
 */
const rich = tinyProblem((input) => {
  const byId = new Map(input.sections.map((s) => [s.id, s]));
  const copy = (id: string, newId: string) => ({ ...mustGet(byId, id), id: newId });
  return {
    ...input,
    sections: [...input.sections, copy("ENG 201-01", "ENG 201-02"), copy("ENG 202-01", "ENG 202-02"), copy("ENG 202-01", "ENG 202-03")],
    // A slot of another group (slotGroup) that partly overlaps MWF 11:00 and 12:00.
    timeSlots: [...input.timeSlots, { id: "MW 11:30-12:45", group: "MW75", days: ["M", "W"], start: 690, end: 765, primeTime: true }],
    blackouts: [...input.blackouts, { name: "Lunch", days: ["M", "W", "F"], start: 660, end: 720, rule: "Avoid" }], // blackoutAvoid
    rooms: input.rooms.map((room) => (room.id === "Lab C" ? { ...room, restrictedTo: ["ENG 110"] } : room)), // roomRestriction
    conflictGroups: [{ id: "Cohort", sections: ["ENG 202-01", "ENG 202-02", "ENG 350-01"] }], // conflictGroup
  };
});

/** Every section, placed at a random (slot, room, instructor) from all of them, or left unplaced about 1 time in 8. */
function randomSchedule(problem: Problem, seed: number): Schedule {
  const rng = createRng(seed);
  const { sections, timeSlots, rooms, instructors } = problem.input;
  const schedule: Schedule = new Map();
  for (const section of sections) {
    if (rng.int(8) === 0) continue;
    schedule.set(section.id, { slot: rng.pick(timeSlots).id, room: rng.pick(rooms).id, instructor: rng.pick(instructors).id });
  }
  return schedule;
}

/** A copy of a real timetable with `moves` sections sent to random values. */
function shaken(problem: Problem, schedule: Schedule, seed: number, moves: number): Schedule {
  const rng = createRng(seed);
  const copy = new Map(schedule);
  const { timeSlots, rooms, instructors } = problem.input;
  for (let i = 0; i < moves; i++) {
    copy.set(rng.pick([...copy.keys()]), { slot: rng.pick(timeSlots).id, room: rng.pick(rooms).id, instructor: rng.pick(instructors).id });
  }
  return copy;
}

/** The two sides of the agreement rule for one rule and one schedule. */
function bothSides(rule: Constraint, schedule: Schedule, problem: Problem) {
  const local = [...schedule].reduce((sum, [section, value]) => sum + rule.localCost(section, value, schedule, problem), 0);
  const checked = rule.check(schedule, problem).reduce((sum, v) => sum + v.cost * v.sections.length, 0);
  return { local, checked };
}

const CASES: { name: string; problem: Problem; schedule: Schedule }[] = [
  ...Array.from({ length: 40 }, (_, i) => ({ name: `rich tiny, random seed ${i + 1}`, problem: rich, schedule: randomSchedule(rich, i + 1) })),
  ...(["fall-2025", "winter-2026", "spring-2026"] as const).flatMap((term) => {
    const { problem, schedule } = ewuReference(term);
    return [
      { name: `real ${term}`, problem, schedule },
      ...[1, 2, 3].map((seed) => ({ name: `real ${term}, shaken ${seed}`, problem, schedule: shaken(problem, schedule, seed, 8) })),
    ];
  }),
];

describe("the agreement rule (PLAN.md), for every constraint", () => {
  it.each(EVERY_RULE.map((rule) => [rule.id, rule] as const))(
    "%s: summed localCost equals summed (violation cost x sections named), on every test schedule",
    (_id, rule) => {
      for (const { name, problem, schedule } of CASES) {
        const { local, checked } = bothSides(rule, schedule, problem);
        expect(local, name).toBeCloseTo(checked, 10);
      }
    },
  );

  it.each(EVERY_RULE.map((rule) => [rule.id, rule] as const))(
    "%s: reports a violation in at least one test schedule, so its agreement isn't empty",
    (_id, rule) => {
      expect(CASES.some(({ problem, schedule }) => rule.check(schedule, problem).length > 0)).toBe(true);
    },
  );
});
