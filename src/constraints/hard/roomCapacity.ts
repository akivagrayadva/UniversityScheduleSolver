import { mustGet } from "../../model/prereqGraph.ts";
import { unaryHardConstraint } from "../constraint.ts";

/** A section's room must seat its whole enrollment (PLAN.md, Hard constraints). */
export const roomCapacity = unaryHardConstraint("roomCapacity", (section, value, problem) => {
  const room = mustGet(problem.roomById, value.room);
  if (room.capacity >= section.enrollment) return null;
  return `${section.id} has ${section.enrollment} students, but ${room.id} seats ${room.capacity}`;
});
