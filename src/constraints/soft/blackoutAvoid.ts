import { mustGet } from "../../util/maps.ts";
import { weeklyTimesOverlap } from "../../model/slotOverlap.ts";
import { formatWeeklyTime } from "../../model/weeklyTime.ts";
import { unarySoftConstraint } from "../constraint.ts";

/**
 * Keep sections out of Avoid blackout windows (PLAN.md, Soft constraints):
 * 1 per section whose slot touches any Avoid window, naming the first one
 * (Blackouts tab order), the same convention as blackoutNever. Never
 * windows are blackoutNever's job. Works from the Blackouts tab directly,
 * per the check() data rule.
 */
export const blackoutAvoid = unarySoftConstraint("blackoutAvoid", (section, value, problem) => {
  const slot = mustGet(problem.slotById, value.slot);
  const blackout = problem.input.blackouts.find((b) => b.rule === "Avoid" && weeklyTimesOverlap(slot, b));
  if (blackout === undefined) return null;
  return `${section.id} is at ${slot.id}, during ${blackout.name} (${formatWeeklyTime(blackout)}), which is best avoided`;
});
