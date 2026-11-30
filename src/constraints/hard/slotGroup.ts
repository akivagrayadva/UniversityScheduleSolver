import { mustGet } from "../../model/prereqGraph.ts";
import { unaryHardConstraint } from "../constraint.ts";

/**
 * A section may only meet in a slot whose TimeSlots group matches its
 * slotGroup (PLAN.md, Hard constraints), e.g. an MWF50 section never lands
 * in a TR75 slot. Plain string match.
 */
export const slotGroup = unaryHardConstraint("slotGroup", (section, value, problem) => {
  const slot = mustGet(problem.slotById, value.slot);
  if (slot.group === section.slotGroup) return null;
  return `${section.id} needs a slot in group ${section.slotGroup}, but ${slot.id} is in group ${slot.group}`;
});
