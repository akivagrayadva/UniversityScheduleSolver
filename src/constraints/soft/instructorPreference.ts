import { mustGet } from "../../util/maps.ts";
import { unarySoftConstraint } from "../constraint.ts";

/**
 * Teach in the instructor's preferred slots (PLAN.md, Soft constraints): 1
 * per section whose slot is not one of its instructor's preferred slots.
 * Judged by exact slot, unlike instructorAvailable's time overlap: a
 * preference names the slots wanted. An instructor with no preferences is
 * never penalized.
 */
export const instructorPreference = unarySoftConstraint("instructorPreference", (section, value, problem) => {
  const { id, preferredSlots } = mustGet(problem.instructorById, value.instructor);
  if (preferredSlots.length === 0 || preferredSlots.includes(value.slot)) return null;
  return `${id} prefers ${preferredSlots.join(" or ")}, but teaches ${section.id} at ${value.slot}`;
});
