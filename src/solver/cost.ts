import { checkSchedule } from "../checker/checkSchedule.ts";
import type { Constraint } from "../constraints/constraint.ts";
import { HARD_CONSTRAINTS } from "../constraints/hardConstraints.ts";
import { SOFT_CONSTRAINTS } from "../constraints/softConstraints.ts";
import type { Problem, Schedule, SectionId, SoftConstraintId, Value } from "../model/types.ts";
import { mustGet } from "../util/maps.ts";
import { PRIORITY_WEIGHTS, SOFT_COST_EPSILON } from "./limits.ts";

/**
 * A schedule's cost (PLAN.md, Soft constraints): hard and soft kept apart,
 * because they are compared in order, not added (see compareCost).
 * `hard` is the total hard cost, unscheduled sections included; `soft` is
 * each soft cost times its priority weight.
 */
export interface Cost {
  hard: number;
  soft: number;
}

/** The weight the Settings tab gives a soft rule (PRIORITY_WEIGHTS; Off = 0). */
export function priorityWeight(problem: Problem, id: SoftConstraintId): number {
  return PRIORITY_WEIGHTS[problem.input.settings[id]];
}

/**
 * The whole schedule's cost, the independent way: from the checker's
 * violations (check() only, rules set to Off already left out).
 */
export function scheduleCost(schedule: Schedule, problem: Problem): Cost {
  const weightOf = new Map<string, number>(SOFT_CONSTRAINTS.map((rule) => [rule.id, priorityWeight(problem, rule.id)]));
  const cost: Cost = { hard: 0, soft: 0 };
  for (const violation of checkSchedule(schedule, problem)) {
    if (violation.kind === "hard") cost.hard += violation.cost;
    else cost.soft += mustGet(weightOf, violation.constraint) * violation.cost;
  }
  return cost;
}

/**
 * Negative if `a` is the better cost, positive if `b` is, 0 if they tie.
 * Hard cost first; soft cost only breaks a tie, so no soft total outweighs
 * one hard violation. Soft costs within SOFT_COST_EPSILON count as equal.
 */
export function compareCost(a: Cost, b: Cost): number {
  if (a.hard !== b.hard) return a.hard - b.hard;
  if (Math.abs(a.soft - b.soft) <= SOFT_COST_EPSILON) return 0;
  return a.soft - b.soft;
}

/** Nothing wrong at all: no hard cost, and soft cost within SOFT_COST_EPSILON of 0. */
export function isZeroCost(cost: Cost): boolean {
  return cost.hard === 0 && cost.soft <= SOFT_COST_EPSILON;
}

/**
 * The weighted soft cost of placing `section` at `value`, given the rest of
 * `schedule` (its own entry ignored): the score value ordering sorts by
 * (PLAN.md, Solver pipeline). Rules set to Off cost nothing.
 */
export function valueScore(section: SectionId, value: Value, schedule: Schedule, problem: Problem): number {
  let score = 0;
  for (const rule of SOFT_CONSTRAINTS) {
    const weight = priorityWeight(problem, rule.id);
    if (weight !== 0) score += weight * rule.localCost(section, value, schedule, problem);
  }
  return score;
}

/**
 * Exactly how the whole schedule's cost changes if `section` moves to `to`
 * (from wherever `schedule` has it, or from unscheduled). minConflicts
 * relies on this being exact, not an estimate.
 *
 * For unary and pair rules the change is the section's localCost at `to`
 * minus its localCost where it was: only violations involving it change.
 * Not so for a whole-schedule rule: instructorMaxLoad names all of an
 * overloaded instructor's sections in one violation, so each section's
 * localCost holds the whole overage, and the difference can be wrong (one
 * section moving from 3 over to an instructor who becomes 1 over looks
 * like -2, but the total does not change). So whole-schedule rules are
 * worked out with check() before and after, which for that rule is cheap.
 */
export function moveDelta(section: SectionId, to: Value, schedule: Schedule, problem: Problem): Cost {
  const from = schedule.get(section);
  let after: Schedule | undefined; // made only if a whole-schedule rule needs it
  const ruleDelta = (rule: Constraint): number => {
    if (rule.scope === "global") {
      after ??= new Map(schedule).set(section, to);
      return totalCost(rule, after, problem) - totalCost(rule, schedule, problem);
    }
    const was = from === undefined ? 0 : rule.localCost(section, from, schedule, problem);
    return rule.localCost(section, to, schedule, problem) - was;
  };

  // Placing an unscheduled section removes its "unscheduled" cost of 1.
  const delta: Cost = { hard: from === undefined ? -1 : 0, soft: 0 };
  for (const rule of HARD_CONSTRAINTS) delta.hard += ruleDelta(rule);
  for (const rule of SOFT_CONSTRAINTS) {
    const weight = priorityWeight(problem, rule.id);
    if (weight !== 0) delta.soft += weight * ruleDelta(rule);
  }
  return delta;
}

/** One rule's total cost over a whole schedule, from its check(). */
function totalCost(rule: Constraint, schedule: Schedule, problem: Problem): number {
  return rule.check(schedule, problem).reduce((sum, violation) => sum + violation.cost, 0);
}
