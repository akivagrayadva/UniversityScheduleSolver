import { HARD_CONSTRAINTS } from "../constraints/hardConstraints.ts";
import type { Problem, Schedule, Violation } from "../model/types.ts";

/**
 * The independent proof that a schedule is valid (PLAN.md, Transparency):
 * every hard violation, worked out from scratch. It uses only each
 * constraint's check(), never localCost() or anything the solver kept,
 * so the solver's output can be trusted without trusting the solver.
 *
 *   1. "unscheduled": every section on the Sections tab with no value
 *      (the constraints only look at placed sections).
 *   2. Every hard constraint's check(), in HARD_CONSTRAINTS order.
 *
 * An empty result means every section is placed and no hard rule is broken.
 */
export function checkSchedule(schedule: Schedule, problem: Problem): Violation[] {
  const unscheduled = problem.input.sections
    .filter((section) => !schedule.has(section.id))
    .map(
      (section): Violation => ({
        constraint: "unscheduled",
        kind: "hard",
        sections: [section.id],
        cost: 1,
        message: `${section.id} has no time, room or instructor yet`,
      }),
    );
  return [...unscheduled, ...HARD_CONSTRAINTS.flatMap((constraint) => constraint.check(schedule, problem))];
}
