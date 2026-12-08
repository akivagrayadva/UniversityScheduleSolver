import { describe, expect, it } from "vitest";
import { instructorMaxLoad } from "../constraints/hard/instructorMaxLoad.ts";
import type { Problem, Schedule, Settings, Value } from "../model/types.ts";
import { ewuReference, randomSchedule, richTinyProblem, shaken, tinyProblem, tinyReference } from "../testing/problem.ts";
import { mustGet } from "../util/maps.ts";
import { createRng } from "../util/rng.ts";
import { compareCost, isZeroCost, moveDelta, priorityWeight, scheduleCost, valueScore, type Cost } from "./cost.ts";

// Tiny's Settings: takeTogetherOverlap High (20), everything else Off.
const { problem, schedule: fiveSlots } = tinyReference("fiveSlots");

describe("priorityWeight", () => {
  it("turns each priority into PLAN's weight (Off 0, Low 1, Medium 5, High 20)", () => {
    expect([priorityWeight(problem, "takeTogetherOverlap"), priorityWeight(problem, "primeTime")]).toEqual([20, 0]);
    const all = (["Off", "Low", "Medium", "High"] as const).map((priority) =>
      priorityWeight(tinyProblem((input) => ({ ...input, settings: { ...input.settings, roomFit: priority } })), "roomFit"),
    );
    expect(all).toEqual([0, 1, 5, 20]);
  });
});

describe("scheduleCost", () => {
  it("is 0 / 0 for the fiveSlots reference and 0 / 20 for fourSlots (eng-pathway.md: cost 1 x High)", () => {
    expect(scheduleCost(fiveSlots, problem)).toEqual({ hard: 0, soft: 0 });
    const fourSlots = tinyReference("fourSlots");
    expect(scheduleCost(fourSlots.schedule, fourSlots.problem)).toEqual({ hard: 0, soft: 20 });
  });

  it("counts every unscheduled section as hard cost 1", () => {
    expect(scheduleCost(new Map(), problem)).toEqual({ hard: 9, soft: 0 });
  });

  it("weighs each soft violation by its rule's priority (primeTime on at Medium: ENG 401 at 15:00 costs 5)", () => {
    const primeTimeOn = tinyProblem((input) => ({ ...input, settings: { ...input.settings, primeTime: "Medium" } }));
    expect(scheduleCost(fiveSlots, primeTimeOn)).toEqual({ hard: 0, soft: 5 });
  });
});

describe("compareCost", () => {
  it("puts any hard cost above any soft cost", () => {
    expect(compareCost({ hard: 0, soft: 1_000_000 }, { hard: 1, soft: 0 })).toBeLessThan(0);
    expect(compareCost({ hard: 2, soft: 0 }, { hard: 1, soft: 99 })).toBeGreaterThan(0);
  });

  it("compares soft cost when hard cost ties", () => {
    expect(compareCost({ hard: 1, soft: 3 }, { hard: 1, soft: 5 })).toBeLessThan(0);
  });

  it("treats soft costs within rounding noise as equal (0.1 + 0.2 vs 0.3)", () => {
    expect(compareCost({ hard: 0, soft: 0.1 + 0.2 }, { hard: 0, soft: 0.3 })).toBe(0);
  });
});

describe("isZeroCost", () => {
  it("is true only with no hard cost and soft cost at 0 (within rounding noise)", () => {
    expect([isZeroCost({ hard: 0, soft: 0 }), isZeroCost({ hard: 0, soft: 1e-12 })]).toEqual([true, true]);
    expect([isZeroCost({ hard: 1, soft: 0 }), isZeroCost({ hard: 0, soft: 0.25 })]).toEqual([false, false]);
  });
});

describe("valueScore", () => {
  it("is the weighted soft cost of one value against the rest (ENG 302's take-together partners, x 20)", () => {
    const at = (slot: string) => valueScore("ENG 302-01", { slot, room: "Hall B", instructor: "FOX" }, fiveSlots, problem);
    // 10:00 meets 150 (weight 1); 14:00 meets 350 (2); 15:00 meets 401 (4); 11:00 its prerequisites, free.
    expect([at("MWF 10:00-10:50"), at("MWF 14:00-14:50"), at("MWF 15:00-15:50"), at("MWF 11:00-11:50")]).toEqual([20, 40, 80, 0]);
  });
});

/** The difference between two costs. */
const minus = (a: Cost, b: Cost): Cost => ({ hard: a.hard - b.hard, soft: a.soft - b.soft });

/** Every soft rule on, at Medium, so the moves below exercise all of them. */
const allOn = (p: Problem): Problem => ({
  ...p,
  input: { ...p.input, settings: Object.fromEntries(Object.keys(p.input.settings).map((id) => [id, "Medium"])) as Settings },
});

describe("moveDelta", () => {
  it("is exactly the change in scheduleCost, for random moves on random and real schedules", () => {
    const cases: { problem: Problem; schedule: Schedule }[] = [
      ...[1, 2, 3, 4, 5, 6].map((seed) => ({ problem: allOn(richTinyProblem()), schedule: randomSchedule(richTinyProblem(), seed) })),
      ...(["fall-2025", "spring-2026"] as const).map((term) => {
        const { problem: ewu, schedule } = ewuReference(term);
        return { problem: ewu, schedule: shaken(ewu, schedule, 1, 6) };
      }),
    ];
    const rng = createRng(2026);
    for (const { problem: p, schedule } of cases) {
      const before = scheduleCost(schedule, p);
      for (let i = 0; i < 12; i++) {
        // Any section, placed or not, moved to any value at all.
        const section = rng.pick(p.input.sections).id;
        const to: Value = { slot: rng.pick(p.input.timeSlots).id, room: rng.pick(p.input.rooms).id, instructor: rng.pick(p.input.instructors).id };
        const real = minus(scheduleCost(new Map(schedule).set(section, to), p), before);
        const delta = moveDelta(section, to, schedule, p);
        expect(delta.hard).toBe(real.hard);
        expect(delta.soft).toBeCloseTo(real.soft, 9);
      }
    }
  });

  it("gets an instructor's limit right where the localCost difference would not (worked by hand)", () => {
    // Baker teaches 5 sections (limit 2: 3 over); Adams 2 (at the limit).
    const at = (slot: string, room: string, instructor: string) => ({ slot, room, instructor });
    const schedule: Schedule = new Map([
      ["ENG 101-01", at("MWF 09:00-09:50", "Hall A", "BAKER")],
      ["ENG 150-01", at("MWF 10:00-10:50", "Hall A", "BAKER")],
      ["ENG 201-01", at("MWF 11:00-11:50", "Hall A", "BAKER")],
      ["ENG 202-01", at("MWF 14:00-14:50", "Hall A", "BAKER")],
      ["ENG 301-01", at("MWF 15:00-15:50", "Hall A", "BAKER")],
      ["ENG 110-01", at("MWF 09:00-09:50", "Lab C", "ADAMS")],
      ["ENG 302-01", at("MWF 10:00-10:50", "Lab C", "ADAMS")],
    ]);
    const to = at("MWF 14:00-14:50", "Hall A", "ADAMS"); // ENG 202-01 moves from Baker to Adams
    const naive = instructorMaxLoad.localCost("ENG 202-01", to, schedule, problem)
      - instructorMaxLoad.localCost("ENG 202-01", mustGet(schedule, "ENG 202-01"), schedule, problem);
    const loadCost = (s: Schedule) => instructorMaxLoad.check(s, problem).reduce((sum, v) => sum + v.cost, 0);
    const exact = loadCost(new Map(schedule).set("ENG 202-01", to)) - loadCost(schedule);
    expect([naive, exact]).toEqual([-2, 0]); // Baker 3 over -> 2 over, Adams 0 -> 1 over
    const real = minus(scheduleCost(new Map(schedule).set("ENG 202-01", to), problem), scheduleCost(schedule, problem));
    expect(moveDelta("ENG 202-01", to, schedule, problem).hard).toBe(real.hard);
  });

  it("counts placing an unscheduled section as removing its hard cost of 1", () => {
    const without401 = new Map(fiveSlots);
    without401.delete("ENG 401-01");
    expect(moveDelta("ENG 401-01", mustGet(fiveSlots, "ENG 401-01"), without401, problem)).toEqual({ hard: -1, soft: 0 });
  });
});
