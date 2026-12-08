import { pairSoftConstraint, whenTheyMeet } from "../constraint.ts";

/**
 * Spread a course's sections over the week (PLAN.md, Soft constraints): 1
 * per pair of sections of the same course that meet at overlapping times,
 * so students have a real choice between them. The pair factory only asks
 * about pairs whose slots overlap.
 */
export const sectionSpread = pairSoftConstraint("sectionSpread", (a, b) => {
  if (a.section.course !== b.section.course) return null;
  return `${a.section.id} and ${b.section.id} are both ${a.section.course} and meet ${whenTheyMeet(a, b)}`;
});
