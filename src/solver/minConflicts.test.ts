import { describe, expect, it } from "vitest";
import type { Problem, Schedule } from "../model/types.ts";
import type { TraceEvent } from "../trace/trace.ts";
import { ewuReference, tinyProblem, tinyReference } from "../testing/problem.ts";
import { createRng } from "../util/rng.ts";
import { backtrack } from "./backtrack.ts";
import { scheduleCost, type Cost } from "./cost.ts";
import { REPAIR_CHECK_BUDGET, REPAIR_STALL_MOVES_PER_SECTION, REPAIR_WALK_CHANCE, SEARCH_CHECK_BUDGET } from "./limits.ts";
import { minConflicts, type RepairOptions } from "./minConflicts.ts";
import { prune } from "./prune.ts";

/** A starting point the way solve.ts gets one: a schedule from the search (plain shuffle, so it has soft costs to repair). */
function searched(problem: Problem, seed: number): Schedule {
  return backtrack(problem, prune(problem), { rng: createRng(seed), checkBudget: SEARCH_CHECK_BUDGET, mrv: true, forwardChecking: true }).schedule;
}

function repair(problem: Problem, start: Schedule, seed: number, overrides: Partial<RepairOptions> = {}) {
  return minConflicts(problem, prune(problem), start, {
    rng: createRng(seed),
    checkBudget: REPAIR_CHECK_BUDGET,
    stallMovesPerSection: REPAIR_STALL_MOVES_PER_SECTION,
    walkChance: REPAIR_WALK_CHANCE,
    ...overrides,
  });
}

/** The before and after costs a repair event records: "cost 0 / 60 -> 0 / 40". */
function costsOf(event: TraceEvent): [Cost, Cost] {
  const match = /^cost (\S+) \/ (\S+) -> (\S+) \/ (\S+)$/.exec(event.reason);
  if (!match) throw new Error(`not a repair reason: ${event.reason}`);
  const [hardBefore, softBefore, hardAfter, softAfter] = match.slice(1).map(Number);
  return [{ hard: hardBefore, soft: softBefore }, { hard: hardAfter, soft: softAfter }];
}

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/** A short repair budget for real terms, whose full repair takes seconds (tests here don't need it all). */
const QUICK = { checkBudget: 30_000 };

describe("minConflicts", () => {
  it("repairs tiny with 5 slots to eng-pathway.md's optimum, cost 0, for every seed", () => {
    // Without the walk, 7 of 50 seeds got stuck at 30: the move that frees a
    // room belongs to a section with no cost of its own (see the walk tests).
    // The 4-slot optimum needs several repair runs as well: solve.test.ts.
    const { problem } = tinyReference("fiveSlots");
    for (const seed of SEEDS) {
      expect(repair(problem, searched(problem, seed), seed).cost, `seed ${seed}`).toEqual({ hard: 0, soft: 0 });
    }
  });

  it("with the walk, also moves sections that have no cost (ENG 110, an island course)", () => {
    const { problem } = tinyReference("fourSlots");
    const moved = (walkChance: number) =>
      SEEDS.some((seed) => repair(problem, searched(problem, seed), seed, { walkChance }).events.some((e) => e.section === "ENG 110-01"));
    expect(moved(1)).toBe(true);
    expect(moved(0)).toBe(false); // only sections in a violation are ever picked
  });

  it("keeps an exact running total: its cost equals the checker's scheduleCost of what it returns", () => {
    for (const { problem, start } of [
      { problem: tinyReference("fourSlots").problem, start: searched(tinyReference("fourSlots").problem, 2) },
      { problem: ewuReference("fall-2025").problem, start: searched(ewuReference("fall-2025").problem, 1) },
    ]) {
      const result = repair(problem, start, 1, QUICK);
      expect(result.cost.hard).toBe(scheduleCost(result.schedule, problem).hard);
      expect(result.cost.soft).toBeCloseTo(scheduleCost(result.schedule, problem).soft, 6);
    }
  });

  it("never makes a move that raises the cost, and never brings back a hard violation", () => {
    const { problem } = tinyReference("fourSlots");
    for (const seed of SEEDS) {
      const { events } = repair(problem, searched(problem, seed), seed);
      for (const event of events) {
        const [before, after] = costsOf(event);
        expect(after.hard).toBe(0);
        expect(after.soft).toBeLessThanOrEqual(before.soft);
      }
    }
  });

  it("lowers the soft cost of a real term's search result, keeping it valid", () => {
    const { problem } = ewuReference("fall-2025");
    const start = searched(problem, 1);
    const result = repair(problem, start, 1, QUICK);
    expect(result.cost.hard).toBe(0);
    expect(result.cost.soft).toBeLessThan(scheduleCost(start, problem).soft);
  });

  it("brings an over-full partial schedule down to the hard-cost minimum (tiny with 2 slots: 3)", () => {
    // 6 room-time places for 9 sections: at least 3 unscheduled or clashing.
    const twoSlots = tinyProblem((input) => ({
      ...input,
      timeSlots: input.timeSlots.filter((slot) => ["MWF 09:00-09:50", "MWF 10:00-10:50"].includes(slot.id)),
    }));
    const start = searched(twoSlots, 1);
    expect(scheduleCost(start, twoSlots).hard).toBe(3); // the search's best partial: 6 placed
    for (const seed of [1, 2, 3]) expect(repair(twoSlots, start, seed).cost.hard).toBe(3);
  });

  it("leaves an unplaceable section unscheduled (only pruned values are tried)", () => {
    const noRoomFor101 = tinyProblem((input) => ({
      ...input,
      sections: input.sections.map((s) => (s.id === "ENG 101-01" ? { ...s, enrollment: 100 } : s)),
    }));
    const result = repair(noRoomFor101, searched(noRoomFor101, 1), 1);
    expect(result.schedule.has("ENG 101-01")).toBe(false);
    expect(result.cost.hard).toBe(1);
  });

  it("gives the same result for the same seed", () => {
    const { problem } = tinyReference("fourSlots");
    const start = searched(problem, 3);
    const [a, b] = [repair(problem, start, 5), repair(problem, start, 5)];
    expect(JSON.stringify([...a.schedule])).toBe(JSON.stringify([...b.schedule]));
    expect([a.checks, a.moves]).toEqual([b.checks, b.moves]);
  });

  it("stops when its budget runs out, or after too long without a new best, returning the best seen", () => {
    const { problem } = tinyReference("fourSlots");
    const start = searched(problem, 1);
    const startCost = scheduleCost(start, problem);
    const noBudget = repair(problem, start, 1, { checkBudget: 0 });
    expect([noBudget.moves, noBudget.checks]).toEqual([0, 0]);
    expect(noBudget.cost).toEqual(startCost);
    const noPatience = repair(problem, start, 1, { stallMovesPerSection: 0 });
    expect(noPatience.moves).toBe(0);
  });
});
