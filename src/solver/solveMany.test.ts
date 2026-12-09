import { describe, expect, it } from "vitest";
import impossible from "../../samples/impossible.json";
import impossibleExpected from "../../samples/impossible.expected.json";
import { checkSchedule } from "../checker/checkSchedule.ts";
import { diffSchedules } from "../compare/diffSchedules.ts";
import { buildProblem } from "../io/buildProblem.ts";
import { validateInput } from "../io/validateInput.ts";
import type { Problem } from "../model/types.ts";
import { ewuReference, hardOnly, tinyProblem, tinyReference } from "../testing/problem.ts";
import { compareCost, scheduleCost } from "./cost.ts";
import { minimumDifferent, rankOptions, solveMany, type KeptOption, type SolveManyResult } from "./solveMany.ts";

/** What every batch must satisfy, whatever the problem (PLAN.md, Multiple results). */
function expectSoundBatch(batch: SolveManyResult, problem: Problem) {
  const { options } = batch;
  const needed = minimumDifferent(problem.input.sections.length);
  options.forEach((option, i) => {
    // Checked independently, and scored the way the checker scores it.
    expect(option.violations).toEqual(checkSchedule(option.schedule, problem));
    expect(option.cost).toEqual(scheduleCost(option.schedule, problem));
    // Ranked best first.
    if (i > 0) expect(compareCost(options[i - 1].cost, option.cost)).toBeLessThanOrEqual(0);
    // "Differs from #1".
    expect(option.differsFromFirst).toBe(diffSchedules(options[0].schedule, option.schedule, problem).different);
    // Far enough from every other option.
    for (const other of options.slice(i + 1)) {
      expect(diffSchedules(option.schedule, other.schedule, problem).different).toBeGreaterThanOrEqual(needed);
    }
  });
}

/** samples/impossible.json as a Problem (tiny over-constrained: 2 usable slots, ENG 101 too big for any room). */
function impossibleProblem(): Problem {
  const { input } = validateInput(impossible);
  if (input === null) throw new Error("impossible.json should validate");
  return buildProblem(input);
}

/** Tiny cut down to ENG 401-01 alone (pinned to EVANS), with only the given slots. */
function lone401(slots: string[]): Problem {
  return tinyProblem((input) => ({
    ...input,
    sections: input.sections.filter((s) => s.id === "ENG 401-01"),
    timeSlots: input.timeSlots.filter((slot) => slots.includes(slot.id)),
  }));
}

describe("minimumDifferent", () => {
  it.each([
    [0, 1],
    [1, 1],
    [9, 1], // tiny
    [10, 1],
    [11, 2],
    [30, 3], // 10% of 30 is exactly 3 (computed as 0.1 x 30 in floating point it would round up to 4)
    [44, 5], // EWU winter
    [46, 5], // EWU fall
    [48, 5], // EWU spring
  ])("%i sections: an option must differ in at least %i", (sections, needed) => {
    expect(minimumDifferent(sections)).toBe(needed);
  });
});

describe("solveMany", () => {
  it("builds 3 distinct options for tiny, each checked, ranked, and at eng-pathway.md's optimum", () => {
    for (const [name, optimum] of [
      ["fiveSlots", 0],
      ["fourSlots", 20],
    ] as const) {
      const { problem } = tinyReference(name);
      const batch = solveMany(problem, { seed: 1, count: 3 });
      expectSoundBatch(batch, problem);
      expect(batch.options.map((o) => o.cost)).toEqual([0, 1, 2].map(() => ({ hard: 0, soft: optimum })));
      // Every cost ties, so the order they were built in stands: seeds 1, 2, 3, none discarded.
      expect(batch.options.map((o) => o.seed)).toEqual([1, 2, 3]);
      expect([batch.solves, batch.discarded, batch.shortfall]).toEqual([3, 0, null]);
    }
  });

  it("builds 3 distinct valid options for a real term (EWU fall)", () => {
    const { problem } = ewuReference("fall-2025");
    const batch = solveMany(problem, { seed: 1, count: 3, repairCheckBudget: 30_000 });
    expectSoundBatch(batch, problem);
    expect(batch.options).toHaveLength(3);
    for (const option of batch.options) expect(hardOnly(option.violations)).toEqual([]);
  });

  it("gives over-constrained input best-effort options, each at the hand-worked minimum hard cost (impossible.json)", () => {
    const problem = impossibleProblem();
    const batch = solveMany(problem, { seed: 1, count: 3 });
    expectSoundBatch(batch, problem);
    expect(batch.options).toHaveLength(3);
    for (const option of batch.options) {
      expect(option.cost.hard).toBe(impossibleExpected.minimumHardCost);
      expect(option.unplaceable.map((u) => u.section)).toEqual(impossibleExpected.unplaceable);
    }
  });

  it("finds the other schedule at once when there are exactly two (one section, two slots)", () => {
    // Option 2's penalty pushes it off option 1's slot, onto the only other one.
    const problem = lone401(["MWF 09:00-09:50", "MWF 10:00-10:50"]);
    const batch = solveMany(problem, { seed: 1, count: 2 });
    expectSoundBatch(batch, problem);
    expect(new Set(batch.options.map((o) => o.schedule.get("ENG 401-01")?.slot))).toEqual(new Set(["MWF 09:00-09:50", "MWF 10:00-10:50"]));
    expect([batch.solves, batch.discarded]).toEqual([2, 0]);
  });

  describe("streaming options as they are built (for the worker's progress and Stop)", () => {
    it("reports each kept option in build order, without changing the batch", () => {
      // impossible.json from base seed 2 keeps seeds 2, 3 and 6 (4 and 5 are
      // discarded) and ranks seed 6 first: build order and rank differ.
      const problem = impossibleProblem();
      const streamed: { seed: number; kept: number }[] = [];
      const batch = solveMany(problem, { seed: 2, count: 3, onOption: (option, kept) => streamed.push({ seed: option.seed, kept }) });
      expect(streamed).toEqual([
        { seed: 2, kept: 1 },
        { seed: 3, kept: 2 },
        { seed: 6, kept: 3 },
      ]);
      expect(batch.options.map((o) => o.seed)).toEqual([6, 2, 3]);
      expect(batch).toEqual(solveMany(problem, { seed: 2, count: 3 }));
    });

    it("rankOptions ranks the streamed options exactly as the batch does, and any part of them soundly", () => {
      const problem = impossibleProblem();
      const streamed: KeptOption[] = [];
      const batch = solveMany(problem, { seed: 2, count: 3, onOption: (option) => streamed.push(option) });
      expect(rankOptions(streamed, problem)).toEqual(batch.options);
      // Stopped after two options: those two, best first, compared with the better one.
      const firstTwo = rankOptions(streamed.slice(0, 2), problem);
      expect(firstTwo.map((o) => o.seed).sort()).toEqual([2, 3]);
      expect(compareCost(firstTwo[0].cost, firstTwo[1].cost)).toBeLessThanOrEqual(0);
      expect(firstTwo[0].differsFromFirst).toBe(0);
      expect(firstTwo[1].differsFromFirst).toBe(diffSchedules(firstTwo[0].schedule, firstTwo[1].schedule, problem).different);
    });
  });

  describe("deterministic batch: same input + base seed => same options", () => {
    it.each([
      ["tiny with 4 slots", () => tinyReference("fourSlots").problem, { seed: 1, count: 3 }, 0],
      // Base seed 2 discards 2 results along the way, so retries are covered too.
      ["impossible.json, with discarded results", impossibleProblem, { seed: 2, count: 3 }, 2],
      ["the real EWU fall term", () => ewuReference("fall-2025").problem, { seed: 1, count: 2, repairCheckBudget: 30_000 }, 0],
    ] as const)("%s: two runs give identical batches (schedules, costs, order, traces, counts)", (_name, problemOf, options, discarded) => {
      // Built twice from scratch, so nothing is shared between the runs.
      const first = solveMany(problemOf(), options);
      expect(first.discarded).toBe(discarded);
      expect(solveMany(problemOf(), options)).toEqual(first);
    });

    it("a different base seed gives a different batch", () => {
      const { problem } = tinyReference("fourSlots");
      const schedulesOf = (seed: number) => solveMany(problem, { seed, count: 3 }).options.map((o) => o.schedule);
      expect(schedulesOf(11)).not.toEqual(schedulesOf(1));
    });
  });

  it("returns fewer options than asked for, and says why, when there are no more different schedules", () => {
    // One section, one slot, one instructor: schedules can only differ by room, which does not count.
    const problem = lone401(["MWF 09:00-09:50"]);
    const batch = solveMany(problem, { seed: 1, count: 3 });
    expect(batch.options).toHaveLength(1);
    expect([batch.solves, batch.discarded]).toEqual([6, 5]); // gave up after 2 x 3 solves
    expect(batch.shortfall).toBe(
      "Only 1 of the 3 options asked for could be found. Each option must give at least 1 of the 1 sections " +
        "a different time or instructor from every other option, and 5 schedules the solver found did not. " +
        "This problem may not have 3 schedules that different.",
    );
  });
});
