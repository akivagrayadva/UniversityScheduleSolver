import { mustGet } from "../../util/maps.ts";
import { unarySoftConstraint } from "../constraint.ts";

/**
 * Prefer prime-time slots (PLAN.md, Soft constraints): 1 per section in a
 * slot the TimeSlots tab marks `primeTime = N`.
 */
export const primeTime = unarySoftConstraint("primeTime", (section, value, problem) => {
  const slot = mustGet(problem.slotById, value.slot);
  if (slot.primeTime) return null;
  return `${section.id} is at ${slot.id}, which isn't prime time`;
});
