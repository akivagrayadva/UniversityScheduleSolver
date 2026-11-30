import { mustGet } from "../../model/prereqGraph.ts";
import { weeklyTimesOverlap } from "../../model/slotOverlap.ts";
import { unaryHardConstraint } from "../constraint.ts";

/**
 * An instructor can't teach at a time they are unavailable (PLAN.md, Hard
 * constraints). Judged by time, not slot id (PROJECT-CONTEXT, Decisions):
 * any slot that overlaps one of their unavailable slots is out too.
 */
export const instructorAvailable = unaryHardConstraint("instructorAvailable", (_section, value, problem) => {
  const instructor = mustGet(problem.instructorById, value.instructor);
  const slot = mustGet(problem.slotById, value.slot);
  const busy = instructor.unavailableSlots.find((id) => weeklyTimesOverlap(slot, mustGet(problem.slotById, id)));
  if (busy === undefined) return null;
  const overlap = busy === slot.id ? "" : `, which overlaps ${slot.id}`;
  return `${instructor.id} is unavailable at ${busy}${overlap}`;
});
