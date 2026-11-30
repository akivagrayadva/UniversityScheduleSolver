import { mustGet } from "../../model/prereqGraph.ts";
import { unaryHardConstraint } from "../constraint.ts";

/**
 * A room with restrictedTo filled in may only hold sections of the listed
 * courses, e.g. a biochem lab kept for BCHM courses (PLAN.md, Input notes).
 * An empty restrictedTo means the room is open to any course.
 */
export const roomRestriction = unaryHardConstraint("roomRestriction", (section, value, problem) => {
  const room = mustGet(problem.roomById, value.room);
  if (room.restrictedTo.length === 0 || room.restrictedTo.includes(section.course)) return null;
  return `${room.id} is kept for ${room.restrictedTo.join(", ")}, so ${section.id} can't use it`;
});
