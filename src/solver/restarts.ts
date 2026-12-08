import type { Problem } from "../model/types.ts";
import type { TraceEvent } from "../trace/trace.ts";
import { createRng } from "../util/rng.ts";
import { backtrack, type BacktrackOptions, type BacktrackResult, type SearchStatus } from "./backtrack.ts";
import type { PruneResult } from "./prune.ts";

export interface RestartOptions extends BacktrackOptions {
  // From BacktrackOptions, read here as: `rng` is the option's RNG, which
  // gives each attempt its own seed; `checkBudget` is the total for all
  // attempts together.
  /** Checks the first attempt may use (limits.ts). */
  firstAttemptChecks: number;
  /** Each attempt may use this many times the checks of the one before (limits.ts). */
  growth: number;
}

export interface RestartResult extends BacktrackResult {
  /** How many attempts ran (1 if the first one finished or tried everything). */
  attempts: number;
}

/**
 * Backtracking with restarts. On real data an attempt either finishes in
 * one clean pass or gets trapped by an early choice it never revisits
 * (PROJECT-CONTEXT, EWU winter: an instructor's last slot given away early).
 * So each attempt gets a cap on checks and its own seed; a trapped attempt
 * is abandoned and the next one starts fresh with a larger cap. Seeds come
 * from `options.rng` in order, so the whole run is still repeatable.
 *
 * Stops at the first complete attempt, or when an attempt ends exhausted
 * (it tried everything, so no restart can do better), or when the budget
 * is spent. Returns the complete schedule, or else the attempt with the
 * most sections placed (the first, on a tie).
 *
 * The trace holds every event of the returned attempt, and one restart
 * event for each other attempt; step numbers run on across attempts.
 */
export function searchWithRestarts(problem: Problem, pruned: PruneResult, options: RestartOptions): RestartResult {
  const runs: { result: BacktrackResult; stepOffset: number }[] = [];
  let checks = 0;
  let steps = 0;
  let cap = options.firstAttemptChecks;
  let last: BacktrackResult;
  do {
    last = backtrack(problem, pruned, {
      ...options,
      rng: createRng(options.rng.int(2 ** 32)),
      checkBudget: Math.min(Math.round(cap), options.checkBudget - checks),
      score: scoreFor(runs.length + 1, options.score),
    });
    runs.push({ result: last, stepOffset: steps });
    checks += last.checks;
    steps += last.steps;
    cap *= options.growth;
  } while (last.status === "outOfBudget" && checks < options.checkBudget);

  const chosen = runs.reduce((best, run) => (run.result.schedule.size > best.result.schedule.size ? run : best));
  const status: SearchStatus = last.status;
  const total = problem.input.sections.length;
  const events: TraceEvent[] = [];
  runs.forEach(({ result, stepOffset }, i) => {
    if (result === chosen.result) {
      events.push(...result.events.map((event) => ({ ...event, step: event.step + stepOffset })));
    } else {
      const reason = `attempt ${i + 1} stopped after ${result.checks} checks with ${result.schedule.size} of ${total} sections placed`;
      events.push({ step: stepOffset + result.steps, phase: "backtrack", event: "restart", reason });
    }
  });
  return { schedule: chosen.result.schedule, status, checks, steps, events, attempts: runs.length };
}

/**
 * The score attempt number `attempt` (counting from 1) orders values by:
 * the soft-cost score for the first attempt only (PLAN.md, Solver
 * pipeline). Soft costs are mostly distinct, so ordering every attempt by
 * them would try values in the same order every time and fall into the
 * same trap; later attempts use a plain seeded shuffle instead, and soft
 * quality is left to minConflicts.ts.
 */
export function scoreFor(attempt: number, score: BacktrackOptions["score"]): BacktrackOptions["score"] {
  return attempt === 1 ? score : undefined;
}
