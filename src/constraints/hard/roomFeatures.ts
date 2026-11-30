import { mustGet } from "../../model/prereqGraph.ts";
import { unaryHardConstraint } from "../constraint.ts";

/**
 * A section's room must have every feature the section requires (PLAN.md,
 * Hard constraints). A room's type is a feature too ("chem lab"), so no
 * other kind of room can stand in for it. Feature names were lowercased
 * by validation, so a plain comparison is enough.
 */
export const roomFeatures = unaryHardConstraint("roomFeatures", (section, value, problem) => {
  const room = mustGet(problem.roomById, value.room);
  const missing = section.requiredFeatures.filter((feature) => !room.features.includes(feature));
  if (missing.length === 0) return null;
  return `${section.id} needs ${missing.join(" and ")}, which ${room.id} doesn't have`;
});
