import { HARD_CONSTRAINTS } from "../constraints/hardConstraints.ts";
import type { Problem, Schedule, SectionId, Value } from "../model/types.ts";
import type { TraceEvent } from "../trace/trace.ts";
import { mustGet } from "../util/maps.ts";
import type { Rng } from "../util/rng.ts";
import { compareCost, isZeroCost, moveDelta, scheduleCost, valueScore, type Cost } from "./cost.ts";
import type { DiversityPenalty } from "./diversity.ts";
import type { PruneResult } from "./prune.ts";
import { SOFT_COST_EPSILON } from "./limits.ts";

export interface RepairOptions {
  /** The run's seeded RNG: picks the section to fix and breaks ties between equally good values. */
  rng: Rng;
  /** How many checks the repair may make (what is left of the option's budget). */
  checkBudget: number;
  /** Give up after this many moves per placeable section without a new best (limits.ts). */
  stallMovesPerSection: number;
  /** The chance a move picks from every placeable section, not only those in a violation (limits.ts). */
  walkChance: number;
  /**
   * An extra soft cost per placed section that the repair also minimizes:
   * the diversity penalty for options after the first (diversity.ts). Left
   * out: none, and the repair behaves exactly as without it.
   */
  penalty?: DiversityPenalty;
}

export interface RepairResult {
  /** The best schedule seen (the start, if nothing beat it). */
  schedule: Schedule;
  /**
   * Its cost, kept up to date move by move: scheduleCost, plus the penalty
   * of its placed sections in the soft part (tested). So with a penalty
   * this is what the repair minimized, not the schedule's real cost.
   */
  cost: Cost;
  /** Tests of one value each: one per section checked for conflicts, one per candidate value. */
  checks: number;
  /** Moves that changed a section's value. */
  moves: number;
  /** One repair event per move, numbered from 1 (solve.ts continues the search's numbering). */
  events: TraceEvent[];
}

/**
 * Min-conflicts local search (PLAN.md, Solver pipeline step 3): start from
 * the search's schedule, complete or partial, and improve it one move at a
 * time.
 *
 * Each move picks a seeded-random section with a hard problem (in a hard
 * violation, or placeable but unscheduled) or, if there is none, one with
 * soft cost. With chance walkChance it picks from every placeable section
 * instead: the move that unblocks an improvement can belong to a section
 * with no cost of its own (moving a free course out of a room another
 * section needs), which is never in a violation. It then tries every
 * value in the section's pruned domain, scoring each with
 * moveDelta (exact); and takes the best. Staying put is always a
 * candidate (a change of 0), so a move never raises the cost: from a
 * schedule with no hard violation, none ever comes back. A move that
 * leaves the cost the same is allowed (to cross flat stretches); ties go
 * to whichever the seeded shuffle tried first.
 *
 * Stops at zero cost, when the budget runs out, or after
 * stallMovesPerSection x placeable sections moves without a new best.
 * Unplaceable sections stay unscheduled: only pruned values are tried.
 *
 * A penalty (options.penalty) joins the soft cost everywhere: a section it
 * charges counts as soft-conflicted, and a move's change includes the
 * penalty's change (exact, since it depends only on the section's own
 * value).
 */
export function minConflicts(problem: Problem, pruned: PruneResult, start: Schedule, options: RepairOptions): RepairResult {
  const penalty = options.penalty ?? NO_PENALTY;
  const placeable = problem.input.sections.map((s) => s.id).filter((id) => mustGet(pruned.domains, id).length > 0);
  const current: Schedule = new Map(start);
  const real = scheduleCost(current, problem);
  let cost: Cost = { hard: real.hard, soft: real.soft + penaltyTotal(current, penalty) };
  let best = { schedule: new Map(current), cost };
  const events: TraceEvent[] = [];
  let checks = 0;
  let moves = 0;
  let sinceBest = 0;
  const patience = options.stallMovesPerSection * placeable.length;

  while (!isZeroCost(best.cost) && checks < options.checkBudget && sinceBest < patience) {
    sinceBest += 1;
    let candidates = placeable;
    if (options.rng.next() >= options.walkChance) {
      candidates = conflictedSections(placeable, current, problem, penalty);
      checks += placeable.length;
    }
    if (candidates.length === 0) break;
    const section = options.rng.pick(candidates);
    const was = current.get(section);
    const wasPenalty = was === undefined ? 0 : penalty(section, was);

    // The best value for it, against everything else where it is now.
    let choice: Value | undefined;
    let choiceDelta: Cost = { hard: 0, soft: 0 }; // staying put
    for (const value of options.rng.shuffle(mustGet(pruned.domains, section))) {
      checks += 1;
      const delta = moveDelta(section, value, current, problem);
      delta.soft += penalty(section, value) - wasPenalty;
      if (compareCost(delta, choiceDelta) < 0 || (choice === undefined && compareCost(delta, choiceDelta) === 0)) {
        choice = value;
        choiceDelta = delta;
      }
    }
    if (choice === undefined || (was !== undefined && sameValue(was, choice))) continue;

    const before = cost;
    current.set(section, choice);
    cost = { hard: cost.hard + choiceDelta.hard, soft: cost.soft + choiceDelta.soft };
    moves += 1;
    events.push({ step: moves, phase: "repair", event: "repair", section, value: choice, reason: `cost ${show(before)} -> ${show(cost)}` });
    if (compareCost(cost, best.cost) < 0) {
      best = { schedule: new Map(current), cost };
      sinceBest = 0;
    }
  }
  return { schedule: best.schedule, cost: best.cost, checks, moves, events };
}

/**
 * The sections a move should go to: every placeable section with a hard
 * problem (unscheduled, or some hard rule's localCost above 0); if there
 * are none, every section with weighted soft cost or a penalty.
 */
function conflictedSections(placeable: SectionId[], schedule: Schedule, problem: Problem, penalty: DiversityPenalty): SectionId[] {
  const hard = placeable.filter((section) => {
    const value = schedule.get(section);
    return value === undefined || HARD_CONSTRAINTS.some((rule) => rule.localCost(section, value, schedule, problem) > 0);
  });
  if (hard.length > 0) return hard;
  return placeable.filter((section) => {
    const value = mustGet(schedule, section);
    return valueScore(section, value, schedule, problem) + penalty(section, value) > SOFT_COST_EPSILON;
  });
}

/** No penalty: what the repair minimizes is the schedule's real cost. */
const NO_PENALTY: DiversityPenalty = () => 0;

/** The penalty over a whole schedule: summed over its placed sections. */
function penaltyTotal(schedule: Schedule, penalty: DiversityPenalty): number {
  let total = 0;
  for (const [section, value] of schedule) total += penalty(section, value);
  return total;
}

function sameValue(a: Value, b: Value): boolean {
  return a.slot === b.slot && a.room === b.room && a.instructor === b.instructor;
}

/** A cost as the trace shows it: "0 / 40" (soft to 2 decimal places at most). */
function show(cost: Cost): string {
  return `${cost.hard} / ${Number(cost.soft.toFixed(2))}`;
}
