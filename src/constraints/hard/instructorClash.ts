import { pairHardConstraint, whenTheyMeet } from "../constraint.ts";

/** No instructor teaching two sections at overlapping times (PLAN.md, Hard constraints). */
export const instructorClash = pairHardConstraint("instructorClash", (a, b) => {
  if (a.value.instructor !== b.value.instructor) return null;
  return `${a.value.instructor} teaches ${a.section.id} and ${b.section.id} ${whenTheyMeet(a, b)}`;
});
