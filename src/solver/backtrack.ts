import { HARD_CONSTRAINTS } from "../constraints/hardConstraints.ts";
import type { Problem, Schedule, SectionId, Value } from "../model/types.ts";
import type { TraceEvent } from "../trace/trace.ts";
import { mustGet } from "../util/maps.ts";
import type { Rng } from "../util/rng.ts";
import { nextSection, orderValues, sectionKeys } from "./ordering.ts";
import type { PruneResult } from "./prune.ts";

/** The hard rules between sections. Unary rules were settled by pruning. */
const SEARCH_RULES = HARD_CONSTRAINTS.filter((rule) => rule.scope !== "unary");

export interface BacktrackOptions {
  /** The run's seeded RNG: the only source of randomness (value tie-breaks). */
  rng: Rng;
  /** How many checks the search may make (limits.ts has the default). */
  checkBudget: number;
  /** Lower scores are tried first. M2 passes () => 0 (no soft constraints yet); M3 passes the soft cost. */
  score: (section: SectionId, value: Value, schedule: Schedule) => number;
  /** Pick the section with the fewest values left first. Off only for M7's comparison. */
  mrv: boolean;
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
    const order = orderValues(mustGet(live, section), (p) => options.score(section, values[p], schedule), options.rng);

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

      const deadEnd = place(rest, live);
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
