import { HARD_CONSTRAINTS } from "../constraints/hardConstraints.ts";
import type { Problem, Schedule, SectionId, Value } from "../model/types.ts";
import type { TraceEvent } from "../trace/trace.ts";
import { mustGet } from "../util/maps.ts";
import type { Rng } from "../util/rng.ts";
import { nextSection, orderValues, sectionKeys } from "./ordering.ts";
import type { PruneResult } from "./prune.ts";

/** The hard rules between sections. Unary rules were settled by pruning. */
const SEARCH_RULES = HARD_CONSTRAINTS.filter((rule) => rule.scope !== "unary");
const PAIR_RULES = SEARCH_RULES.filter((rule) => rule.scope === "binary");
const WHOLE_SCHEDULE_RULES = SEARCH_RULES.filter((rule) => rule.scope === "global");

/** Every value the same score: orderValues then gives the seeded shuffle alone. */
const NOT_SCORED = () => 0;

export interface BacktrackOptions {
  /** The run's seeded RNG: the only source of randomness (value tie-breaks). */
  rng: Rng;
  /**
   * How many checks the search may make (limits.ts has the default). It is
   * checked before each value is tried, so the search can run over by at
   * most one forward-checking pass (one re-test per live value elsewhere).
   */
  checkBudget: number;
  /**
   * Lower scores are tried first (solve.ts passes the weighted soft cost,
   * cost.ts valueScore); each value scored counts as one check. Left out,
   * the order is a plain seeded shuffle and nothing is scored.
   */
  score?: (section: SectionId, value: Value, schedule: Schedule) => number;
  /** Pick the section with the fewest values left first. Off only for M7's comparison. */
  mrv: boolean;
  /** After each placement, remove the values it rules out from every unplaced section. Off only for M7's comparison. */
  forwardChecking: boolean;
}

/** complete: every placeable section placed. exhausted: everything tried, nothing fits. */
export type SearchStatus = "complete" | "outOfBudget" | "exhausted";

export interface BacktrackResult {
  /** The complete schedule, or else the partial one with the most sections placed (the first found). */
  schedule: Schedule;
  status: SearchStatus;
  /** Tests of one value each; what the budget counts. */
  checks: number;
  /** Values tried; the trace's step numbers. */
  steps: number;
  /** One assign event per value placed and one backtrack event per value given up, in order. */
  events: TraceEvent[];
}

/**
 * Backtracking search (PLAN.md, Solver pipeline step 2) over the domains
 * prune left. Picks a section with ordering.ts, tries its values in
 * order, keeps the first that breaks no hard rule against what is already
 * placed, and moves on; when a section has no value left, it backs up and
 * tries the previous section's next value. Never skips a section, so if
 * the budget runs out or nothing fits, the sections left out are the last
 * in the order.
 *
 * Unplaceable sections (empty domain after pruning) are left out from
 * the start, so "complete" means every other section is placed.
 */
export function backtrack(problem: Problem, pruned: PruneResult, options: BacktrackOptions): BacktrackResult {
  const keys = sectionKeys(problem, pruned.domains);
  const schedule: Schedule = new Map();
  let best: Schedule = new Map();
  const events: TraceEvent[] = [];
  let checks = 0;
  let steps = 0;
  let outOfBudget = false;

  // A section's live domain: positions in its pruned list that are still
  // possible. Plain backtracking never shrinks them; forward checking will.
  const placeable = problem.input.sections.map((s) => s.id).filter((id) => mustGet(pruned.domains, id).length > 0);
  const startingLive = new Map(placeable.map((id) => [id, mustGet(pruned.domains, id).map((_, position) => position)]));

  /** Places `unassigned`; returns null when all are placed, or else the section that ran out of values. */
  function place(unassigned: SectionId[], live: Map<SectionId, number[]>): SectionId | null {
    const liveSize = new Map([...live].map(([id, positions]) => [id, positions.length]));
    const section = nextSection(unassigned, liveSize, keys, { mrv: options.mrv });
    if (section === undefined) return null;
    const rest = unassigned.filter((id) => id !== section);
    const values = mustGet(pruned.domains, section);
    const { score } = options;
    const scored =
      score === undefined
        ? NOT_SCORED
        : (p: number) => {
            checks++; // scoring a value is a test of one value
            return score(section, values[p], schedule);
          };
    const order = orderValues(mustGet(live, section), scored, options.rng);

    for (const position of order) {
      if (checks >= options.checkBudget) {
        outOfBudget = true;
        return section;
      }
      checks++;
      steps++;
      const value = values[position];
      if (SEARCH_RULES.some((rule) => rule.localCost(section, value, schedule, problem) > 0)) continue;

      schedule.set(section, value);
      events.push({ step: steps, phase: "backtrack", event: "assign", section, value, reason: "fits every hard rule so far" });
      if (schedule.size > best.size) best = new Map(schedule);

      let nextLive = live;
      if (options.forwardChecking) {
        const checked = forwardCheck(problem, pruned.domains, schedule, live, rest, section);
        checks += checked.checks;
        if (checked.emptied !== null) {
          // A dead end found now instead of many placements later.
          schedule.delete(section);
          const reason = `${checked.emptied} would have no value left`;
          events.push({ step: steps, phase: "backtrack", event: "backtrack", section, value, reason });
          continue;
        }
        nextLive = checked.live;
      }

      const deadEnd = place(rest, nextLive);
      if (deadEnd === null) return null;
      schedule.delete(section);
      if (outOfBudget) return deadEnd;
      events.push({ step: steps, phase: "backtrack", event: "backtrack", section, value, reason: `${deadEnd} had no value left` });
    }
    return section;
  }

  const deadEnd = place(placeable, startingLive);
  const status: SearchStatus = deadEnd === null ? "complete" : outOfBudget ? "outOfBudget" : "exhausted";
  return { schedule: best, status, checks, steps, events };
}

export interface ForwardCheckResult {
  /** The live domains after the placement (unplaced sections filtered; others as they were). */
  live: Map<SectionId, number[]>;
  /** Values re-tested: each is one check. */
  checks: number;
  /** The first unplaced section left with no value, or null. When set, `live` is incomplete: drop the placement. */
  emptied: SectionId | null;
}

/**
 * Forward checking (PLAN.md, Solver pipeline step 2): `placed` was just
 * added to `schedule`; remove from every unplaced section the values that
 * would now break a hard rule.
 *
 * Invariant (tested): before the placement, every live value already had
 * zero hard localCost against everything placed. So only the new
 * placement can rule a value out, and:
 * - rules between two sections are asked against `placed` alone, a
 *   one-section schedule, which is quick;
 * - the whole-schedule rule (instructorMaxLoad, the only one) can only
 *   change for values with `placed`'s instructor, so only those are asked,
 *   against the full schedule. A new global rule must revisit this.
 */
export function forwardCheck(
  problem: Problem,
  domains: ReadonlyMap<SectionId, Value[]>,
  schedule: Schedule,
  live: ReadonlyMap<SectionId, number[]>,
  unassigned: readonly SectionId[],
  placed: SectionId,
): ForwardCheckResult {
  const placedValue = mustGet(schedule, placed);
  const justPlaced: Schedule = new Map([[placed, placedValue]]);
  const next = new Map(live);
  let checks = 0;

  for (const section of unassigned) {
    const values = mustGet(domains, section);
    const kept = mustGet(live, section).filter((position) => {
      checks++;
      const value = values[position];
      if (PAIR_RULES.some((rule) => rule.localCost(section, value, justPlaced, problem) > 0)) return false;
      if (value.instructor !== placedValue.instructor) return true;
      return WHOLE_SCHEDULE_RULES.every((rule) => rule.localCost(section, value, schedule, problem) === 0);
    });
    if (kept.length === 0) return { live: next, checks, emptied: section };
    next.set(section, kept);
  }
  return { live: next, checks, emptied: null };
}
