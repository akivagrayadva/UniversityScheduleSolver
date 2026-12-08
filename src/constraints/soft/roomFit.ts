import { mustGet } from "../../util/maps.ts";
import { unarySoftConstraint } from "../constraint.ts";

/**
 * Don't waste seats (PLAN.md, Soft constraints): a section in a room with
 * empty seats costs the empty fraction, (capacity - enrollment) /
 * capacity, between 0 and 1. A fraction, not a seat count, so one rule
 * can't outweigh the others, and no threshold is needed. An exact fit
 * costs nothing; a room too small is roomCapacity's job, not this one's.
 */
export const roomFit = unarySoftConstraint("roomFit", (section, value, problem) => {
  const room = mustGet(problem.roomById, value.room);
  const empty = room.capacity - section.enrollment;
  if (empty <= 0) return null;
  return {
    message: `${section.id} has ${section.enrollment} students in ${room.id} (${room.capacity} seats): ${empty} seats empty`,
    cost: empty / room.capacity,
  };
});
