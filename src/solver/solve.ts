import { checkSchedule } from "../checker/checkSchedule.ts";
import type { Problem, Schedule, Violation } from "../model/types.ts";
import type { TraceEvent } from "../trace/trace.ts";
import { createRng } from "../util/rng.ts";
import type { SearchStatus } from "./backtrack.ts";
import { DEFAULT_CHECK_BUDGET, RESTART_FIRST_ATTEMPT_CHECKS, RESTART_GROWTH } from "./limits.ts";
import { valueScore } from "./cost.ts";
import { prune, type Unplaceable } from "./prune.ts";
import { searchWithRestarts } from "./restarts.ts";

export interface SolveOptions {
  /** Same problem and seed, same result. */
  seed: number;
  /** Checks for the whole run; default DEFAULT_CHECK_BUDGET (limits.ts). */
  checkBudget?: number;
  /** Default on. Off only for M7's comparison. */
  mrv?: boolean;
  /** Default on. Off only for M7's comparison. */
  forwardChecking?: boolean;
}

export interface SolveResult {
  /** Complete, or the best partial schedule found. */
  schedule: Schedule;
  status: SearchStatus;
  checks: number;
  steps: number;
  attempts: number;
  /** Sections no value could hold, with the reasons (from pruning). */
  unplaceable: Unplaceable[];
  /** Pruning's events, then the search's, in order. */
  trace: TraceEvent[];
  /** Every remaining violation, from the independent checker (never the solver's own view). */
  violations: Violation[];
}

/**
 * One run of the solver (PLAN.md, Solver pipeline): prune, search with
 * restarts, then check the result from scratch. Only orchestrates; each
 * step is its own file.
 */
export function solve(problem: Problem, options: SolveOptions): SolveResult {
  const pruned = prune(problem);
  const search = searchWithRestarts(problem, pruned, {
    rng: createRng(options.seed),
    checkBudget: options.checkBudget ?? DEFAULT_CHECK_BUDGET,
    firstAttemptChecks: RESTART_FIRST_ATTEMPT_CHECKS,
    growth: RESTART_GROWTH,
    score: (section, value, schedule) => valueScore(section, value, schedule, problem),
    mrv: options.mrv ?? true,
    forwardChecking: options.forwardChecking ?? true,
  });
  return {
    schedule: search.schedule,
    status: search.status,
    checks: search.checks,
    steps: search.steps,
    attempts: search.attempts,
    unplaceable: pruned.unplaceable,
    trace: [...pruned.events, ...search.events],
    violations: checkSchedule(search.schedule, problem),
  };
}
