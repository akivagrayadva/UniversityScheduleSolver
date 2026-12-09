/**
 * Solver options made by hand, for the Results tests (ui/results.test.ts,
 * ui/ResultsStep.test.tsx, trace/whyHere.test.ts). Test-only: excluded
 * from coverage, never imported by app code.
 *
 * Real solves give options nobody worked out by hand; these use tiny's
 * reference schedules instead, so every number in the tests can be
 * checked on paper.
 */
import { checkSchedule } from "../checker/checkSchedule.ts";
import type { Problem, Schedule } from "../model/types.ts";
import { scheduleCost } from "../solver/cost.ts";
import { prune } from "../solver/prune.ts";
import { rankOptions, type KeptOption, type SolveManyResult } from "../solver/solveMany.ts";
import { tinyProblem, tinyReference } from "./problem.ts";

/**
 * A schedule dressed as a finished option: its real cost and violations
 * (from the checker), pruning's trace and unplaceable sections, and
 * made-up search counts (nothing in the Results step reads them).
 */
export function keptOption(schedule: Schedule, problem: Problem, seed: number): KeptOption {
  const pruned = prune(problem);
  return {
    schedule,
    status: "complete",
    cost: scheduleCost(schedule, problem),
    searchChecks: 0,
    repairChecks: 0,
    steps: 0,
    attempts: 0,
    runs: 1,
    repairMoves: 0,
    unplaceable: pruned.unplaceable,
    trace: pruned.events,
    violations: checkSchedule(schedule, problem),
    seed,
  };
}

/**
 * Three options for tiny as loaded (all 6 slots; only take-together
 * overlap switched on, at High = 20), kept in the order a solve might
 * find them and ranked as solveMany ranks them:
 *
 *   1. seed 3, fiveSlots: perfect, cost 0.
 *   2. seed 2, fourSlots: ENG 150 and ENG 302 overlap (weight 1, so 20
 *      weighted); differs from #1 in ENG 302, 350 and 401.
 *   3. seed 1, fiveSlots without ENG 401-01: one hard violation
 *      (unscheduled); differs from #1 in ENG 401-01 only.
 */
export function tinyOptions(): { problem: Problem; result: SolveManyResult } {
  const problem = tinyProblem();
  const five = tinyReference("fiveSlots").schedule;
  const four = tinyReference("fourSlots").schedule;
  const unplaced = new Map(five);
  unplaced.delete("ENG 401-01");
  const kept = [keptOption(unplaced, problem, 1), keptOption(four, problem, 2), keptOption(five, problem, 3)];
  return { problem, result: { options: rankOptions(kept, problem), solves: 3, discarded: 0, shortfall: null } };
}
