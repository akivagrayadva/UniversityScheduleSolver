import { checkSchedule } from "../checker/checkSchedule.ts";
import type { Problem, Schedule, Violation } from "../model/types.ts";
import type { TraceEvent } from "../trace/trace.ts";
import { createRng } from "../util/rng.ts";
import type { SearchStatus } from "./backtrack.ts";
import { compareCost, isZeroCost, scheduleCost, valueScore, type Cost } from "./cost.ts";
import { NO_PENALTY, type DiversityPenalty } from "./diversity.ts";
import {
  REPAIR_CHECK_BUDGET,
  REPAIR_RUNS,
  REPAIR_STALL_MOVES_PER_SECTION,
  REPAIR_WALK_CHANCE,
  RESTART_FIRST_ATTEMPT_CHECKS,
  RESTART_GROWTH,
  SEARCH_CHECK_BUDGET,
} from "./limits.ts";
import { minConflicts, type RepairResult } from "./minConflicts.ts";
import { prune, type Unplaceable } from "./prune.ts";
import { searchWithRestarts, type RestartResult } from "./restarts.ts";

export interface SolveOptions {
  /** Same problem and seed, same result. */
  seed: number;
  /** Checks the search may make, over all runs; default SEARCH_CHECK_BUDGET (limits.ts). */
  searchCheckBudget?: number;
  /** Checks the repair may make, over all runs; default REPAIR_CHECK_BUDGET (limits.ts). 0 = no repair. */
  repairCheckBudget?: number;
  /** Default on. Off only for M7's comparison. */
  mrv?: boolean;
  /** Default on. Off only for M7's comparison. */
  forwardChecking?: boolean;
  /**
   * The diversity penalty that pushes this option away from earlier ones
   * (diversity.ts; solveMany.ts passes it for options after the first). It
   * joins the soft cost the search orders values by and the repair
   * minimizes, but never the cost this returns. Left out: none.
   */
  penalty?: DiversityPenalty;
}

export interface SolveResult {
  /** The best schedule found: complete, or the best partial. */
  schedule: Schedule;
  /** How the winning run's search ended (complete, outOfBudget, exhausted), before repair. */
  status: SearchStatus;
  /**
   * The schedule's real cost, as the checker scores it (cost.ts
   * scheduleCost): hard first, then weighted soft. Never includes the
   * diversity penalty.
   */
  cost: Cost;
  /** Search and repair checks, over all runs. */
  searchChecks: number;
  repairChecks: number;
  /** Values the search tried, and search attempts, over all runs. */
  steps: number;
  attempts: number;
  /** Search-and-repair runs made (at most REPAIR_RUNS). */
  runs: number;
  /** Moves the winning run's repair made. */
  repairMoves: number;
  /** Sections no value could hold, with the reasons (from pruning). */
  unplaceable: Unplaceable[];
  /** Pruning's events, then the winning run's search and repair events, in order. */
  trace: TraceEvent[];
  /** Every remaining violation, from the independent checker (never the solver's own view). */
  violations: Violation[];
}

/**
 * One option (PLAN.md, Solver pipeline): prune, then up to REPAIR_RUNS
 * times search (backtracking with restarts) and repair (minConflicts),
 * each run from its own seed, keeping the best; then check the result from
 * scratch. Stops early at zero cost or when either budget is spent. Only
 * orchestrates; each step is its own file.
 *
 * Several runs because one repair can end in a local minimum that no
 * single move escapes (tiny with 4 slots, 5 seeds in 50); a fresh search
 * gives the repair a different start.
 *
 * With a penalty, the runs are compared (and stop at zero) by real cost
 * plus penalty, the cost they were asked to minimize; the result still
 * reports the real cost.
 */
export function solve(problem: Problem, options: SolveOptions): SolveResult {
  const penalty = options.penalty ?? NO_PENALTY;
  const pruned = prune(problem);
  const rng = createRng(options.seed);
  const searchBudget = options.searchCheckBudget ?? SEARCH_CHECK_BUDGET;
  const repairBudget = options.repairCheckBudget ?? REPAIR_CHECK_BUDGET;
  let searchChecks = 0;
  let repairChecks = 0;
  let steps = 0;
  let attempts = 0;
  let runs = 0;
  let best: { search: RestartResult; repair: RepairResult } | undefined;

  do {
    runs += 1;
    const search = searchWithRestarts(problem, pruned, {
      rng: createRng(rng.int(2 ** 32)),
      checkBudget: Math.max(0, searchBudget - searchChecks),
      firstAttemptChecks: RESTART_FIRST_ATTEMPT_CHECKS,
      growth: RESTART_GROWTH,
      score: (section, value, schedule) => valueScore(section, value, schedule, problem) + penalty(section, value),
      mrv: options.mrv ?? true,
      forwardChecking: options.forwardChecking ?? true,
    });
    searchChecks += search.checks;
    steps += search.steps;
    attempts += search.attempts;

    const repair = minConflicts(problem, pruned, search.schedule, {
      rng: createRng(rng.int(2 ** 32)),
      checkBudget: Math.max(0, repairBudget - repairChecks),
      stallMovesPerSection: REPAIR_STALL_MOVES_PER_SECTION,
      walkChance: REPAIR_WALK_CHANCE,
      penalty,
    });
    repairChecks += repair.checks;
    if (best === undefined || compareCost(repair.cost, best.repair.cost) < 0) best = { search, repair };
  } while (runs < REPAIR_RUNS && !isZeroCost(best.repair.cost) && searchChecks < searchBudget && repairChecks < repairBudget);

  const { search, repair } = best;
  return {
    schedule: repair.schedule,
    status: search.status,
    cost: scheduleCost(repair.schedule, problem), // repair.cost may include the penalty
    searchChecks,
    repairChecks,
    steps,
    attempts,
    runs,
    repairMoves: repair.moves,
    unplaceable: pruned.unplaceable,
    // Repair events are numbered from 1; they continue after the search's steps.
    trace: [...pruned.events, ...search.events, ...repair.events.map((event) => ({ ...event, step: event.step + search.steps }))],
    violations: checkSchedule(repair.schedule, problem),
  };
}
