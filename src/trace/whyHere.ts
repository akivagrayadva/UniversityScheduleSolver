import type { HardConstraintId, Problem, SectionId } from "../model/types.ts";
import { valueScore } from "../solver/cost.ts";
import type { SolveResult } from "../solver/solve.ts";
import { mustGet } from "../util/maps.ts";
import { formatNumber } from "../util/format.ts";

/** What a hard rule removing a value means, in a few plain words, for "why here?". */
const REMOVED_BECAUSE: Record<HardConstraintId, string> = {
  slotGroup: "wrong kind of slot",
  roomCapacity: "room too small",
  roomFeatures: "room missing a feature",
  roomRestriction: "room kept for other courses",
  instructorQualified: "instructor not qualified or not the one named",
  instructorAvailable: "instructor unavailable",
  blackoutNever: "in a Never blackout",
  // Pruning only uses the one-section rules above; these never remove a value there.
  roomClash: "room double-booked",
  instructorClash: "instructor double-booked",
  conflictGroup: "clashes within a conflict group",
  instructorMaxLoad: "instructor over their maximum",
};

/**
 * "Why here?" for one section of one option (PLAN.md, Transparency), as
 * sentences for the admin. Works for any scored schedule, e.g. a
 * department's published timetable (ui/results.ts scoreSchedule):
 *
 *   1. How many (slot, room, instructor) combinations there were, how many
 *      passed the fixed rules, and how many each rule removed. From the
 *      option's own trace (pruning's events), so it says what the solver
 *      actually did.
 *   2. Where it went and what that costs there, weighted by the
 *      priorities; or that it was not placed, and why.
 *   3. Every violation that names the section, from the checker.
 */
export function whyHere(
  section: SectionId,
  option: Pick<SolveResult, "schedule" | "trace" | "violations">,
  problem: Problem,
): string[] {
  const { timeSlots, rooms, instructors } = problem.input;
  const combinations = timeSlots.length * rooms.length * instructors.length;
  // Pruning's events for this section: each names the rule (its reason) and a count.
  const removed = option.trace.flatMap((event) =>
    event.event === "prune" && event.section === section && event.count !== undefined
      ? [{ rule: event.reason as HardConstraintId, count: event.count }]
      : [],
  );
  const passed = combinations - removed.reduce((sum, { count }) => sum + count, 0);
  const reasons = removed.map(({ rule, count }) => `${count} ${REMOVED_BECAUSE[rule]}`);
  const lines = [
    `${combinations} possible combinations of time, room and instructor; ` +
      (reasons.length === 0 ? "all passed the fixed rules." : `${passed} passed the fixed rules (${reasons.join(", ")}).`),
  ];

  const value = option.schedule.get(section);
  if (value === undefined) {
    lines.push(
      passed === 0
        ? "Not placed: no combination passed the fixed rules."
        : "Not placed: none of those fit with the rest of the schedule.",
    );
  } else {
    const instructor = mustGet(problem.instructorById, value.instructor);
    lines.push(`Chosen: ${value.slot}, ${value.room}, ${instructor.name} (${instructor.id}).`);
    const cost = valueScore(section, value, option.schedule, problem);
    lines.push(`Soft cost here: ${formatNumber(cost)}, weighted by the priorities.`);
  }

  const broken = option.violations.filter((violation) => violation.sections.includes(section));
  if (broken.length === 0) lines.push("It breaks no rules that are switched on.");
  for (const violation of broken) lines.push(`Breaks: ${violation.message}`);
  return lines;
}
