import { pairHardConstraint, whenTheyMeet } from "../constraint.ts";

/**
 * Sections in the same ConflictGroup must not meet at overlapping times,
 * e.g. a lecture and its lab (PLAN.md, Hard constraints). A pair that
 * shares several groups is one clash, so one violation naming them all.
 * Reads the ConflictGroups tab directly, per the check() data rule.
 */
export const conflictGroup = pairHardConstraint("conflictGroup", (a, b, problem) => {
  const shared = problem.input.conflictGroups.filter(
    (group) => group.sections.includes(a.section.id) && group.sections.includes(b.section.id),
  );
  if (shared.length === 0) return null;
  const groups = shared.length === 1 ? "conflict group" : "conflict groups";
  const names = shared.map((group) => group.id).join(", ");
  return `${a.section.id} and ${b.section.id} are in ${groups} ${names} but meet ${whenTheyMeet(a, b)}`;
});
