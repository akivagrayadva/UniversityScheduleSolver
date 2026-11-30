import { mustGet } from "../../model/prereqGraph.ts";
import type { InstructorId, SectionId, Violation } from "../../model/types.ts";
import type { Constraint } from "../constraint.ts";

/**
 * No instructor teaches more than their maxSections (PLAN.md, Hard
 * constraints). The one global rule: it depends on how many sections an
 * instructor has in the whole schedule, so it is written out in full
 * rather than built by a factory.
 *
 * One violation per overloaded instructor, naming all their sections, with
 * cost = sections over the limit (PROJECT-CONTEXT, Decisions). So an
 * instructor 1 over with 3 sections costs 1 x 3 under the agreement rule,
 * and each of those 3 sections has a localCost of 1.
 */
export const instructorMaxLoad: Constraint = {
  id: "instructorMaxLoad",
  kind: "hard",
  scope: "global",

  check(schedule, problem) {
    // Instructor -> their placed sections, in schedule order.
    const sectionsOf = new Map<InstructorId, SectionId[]>();
    for (const [sectionId, value] of schedule) {
      const list = sectionsOf.get(value.instructor);
      if (list) list.push(sectionId);
      else sectionsOf.set(value.instructor, [sectionId]);
    }

    const violations: Violation[] = [];
    for (const [instructorId, sections] of sectionsOf) {
      const max = mustGet(problem.instructorById, instructorId).maxSections;
      if (sections.length <= max) continue;
      const count = sections.length === 1 ? "1 section" : `${sections.length} sections`;
      violations.push({
        constraint: "instructorMaxLoad",
        kind: "hard",
        sections,
        cost: sections.length - max,
        message: `${instructorId} teaches ${count} (${sections.join(", ")}), but can take at most ${max}`,
      });
    }
    return violations;
  },

  localCost(sectionId, value, schedule, problem) {
    let load = 1; // this section, at this value
    for (const [otherId, other] of schedule) {
      if (otherId !== sectionId && other.instructor === value.instructor) load += 1;
    }
    return Math.max(0, load - mustGet(problem.instructorById, value.instructor).maxSections);
  },
};
