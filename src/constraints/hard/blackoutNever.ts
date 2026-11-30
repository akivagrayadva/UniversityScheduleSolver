import { mustGet } from "../../model/prereqGraph.ts";
import { weeklyTimesOverlap } from "../../model/slotOverlap.ts";
import { formatWeeklyTime } from "../../model/weeklyTime.ts";
import { unaryHardConstraint } from "../constraint.ts";

/**
 * No section in a slot that meets during a Never blackout window, e.g.
 * Common Hour (PLAN.md, Input notes). Avoid windows are the soft
 * blackoutAvoid constraint's job. Works from the Blackouts tab directly,
 * not problem.blockedBy, per the check() data rule.
 */
export const blackoutNever = unaryHardConstraint("blackoutNever", (section, value, problem) => {
  const slot = mustGet(problem.slotById, value.slot);
  const blackout = problem.input.blackouts.find((b) => b.rule === "Never" && weeklyTimesOverlap(slot, b));
  if (blackout === undefined) return null;
  return `${section.id} is at ${slot.id}, which meets during ${blackout.name} (${formatWeeklyTime(blackout)})`;
});
