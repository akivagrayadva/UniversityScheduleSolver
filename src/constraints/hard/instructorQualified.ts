import { unaryHardConstraint } from "../constraint.ts";

/**
 * Who teaches a section (PLAN.md, Hard constraints; PROJECT-CONTEXT,
 * Decisions). A pinned section must be taught by its pin, who counts as
 * qualified whatever the Qualifications tab says. Any other section needs
 * an instructor the Qualifications tab lists for its course.
 */
export const instructorQualified = unaryHardConstraint("instructorQualified", (section, value, problem) => {
  if (section.instructor !== undefined) {
    if (value.instructor === section.instructor) return null;
    return `${section.id} is pinned to ${section.instructor}, but ${value.instructor} is teaching it`;
  }
  const qualified = problem.input.qualifications.some(
    (q) => q.instructor === value.instructor && q.course === section.course,
  );
  if (qualified) return null;
  return `${value.instructor} is teaching ${section.id}, but isn't qualified for ${section.course}`;
});
