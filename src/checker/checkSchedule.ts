import { HARD_CONSTRAINTS } from "../constraints/hardConstraints.ts";
import { SOFT_CONSTRAINTS } from "../constraints/softConstraints.ts";
import type { Problem, Schedule, Violation } from "../model/types.ts";

/**
 * The independent proof that a schedule is valid (PLAN.md, Transparency):
 * every violation, worked out from scratch. It uses only each
 * constraint's check(), never localCost() or anything the solver kept,
 * so the solver's output can be trusted without trusting the solver.
 *
 *   1. "unscheduled": every section on the Sections tab with no value
 *      (the constraints only look at placed sections).
 *   2. Every hard constraint's check(), in HARD_CONSTRAINTS order.
 *   3. Every soft constraint's check(), in SOFT_CONSTRAINTS order, except
 *      those the Settings tab turns Off. Unweighted: cost.ts applies the
 *      priorities.
 *
 * No violation of kind "hard" means every section is placed and no hard
 * rule is broken; an empty result means the schedule is also perfect.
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
  const softRulesOn = SOFT_CONSTRAINTS.filter((constraint) => problem.input.settings[constraint.id] !== "Off");
  return [
    ...unscheduled,
    ...HARD_CONSTRAINTS.flatMap((constraint) => constraint.check(schedule, problem)),
    ...softRulesOn.flatMap((constraint) => constraint.check(schedule, problem)),
  ];
}
