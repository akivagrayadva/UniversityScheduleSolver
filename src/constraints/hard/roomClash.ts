import { pairHardConstraint, whenTheyMeet } from "../constraint.ts";

/** No two sections in the same room at overlapping times (PLAN.md, Hard constraints). */
export const roomClash = pairHardConstraint("roomClash", (a, b) => {
  if (a.value.room !== b.value.room) return null;
  return `${a.section.id} and ${b.section.id} are both in ${a.value.room} ${whenTheyMeet(a, b)}`;
});
