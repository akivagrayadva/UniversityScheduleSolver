import { buildPrereqGraph } from "../../model/prereqGraph.ts";
import { weeklyTimesOverlap } from "../../model/slotOverlap.ts";
import { takeTogetherPairs, type CoursePair } from "../../model/takeTogetherPairs.ts";
import type { CourseId, Violation } from "../../model/types.ts";
import { mustGet } from "../../util/maps.ts";
import { whenTheyMeet, type Placed, type SoftConstraint } from "../constraint.ts";

/**
 * Keep courses a student could take in the same term apart (PLAN.md,
 * Student pathways). One violation per overlapping pair of sections whose
 * courses A and B are an explicit or take-together pair, costing
 * weight(A, B) / (sections of A x sections of B); summed over a course
 * pair, that is PLAN's weight x fraction of section pairs that overlap.
 *
 * Written out in full instead of with the pair factory, so that check()
 * and localCost() take separate paths (PROJECT-CONTEXT, data rule):
 * check() works everything out from the input (the prerequisite graph and
 * the pairs, once per call; section counts from the Sections tab), while
 * localCost() uses the precomputed pairWeight, sectionCount and
 * overlapping tables. The agreement test then compares two independent
 * calculations of the most involved rule.
 */
export const takeTogetherOverlap: SoftConstraint = {
  id: "takeTogetherOverlap",
  kind: "soft",
  scope: "binary",

  check(schedule, problem) {
    const { input } = problem;
    const graph = buildPrereqGraph(input.courses, input.prerequisites);
    // Only pairs with a weight (explicit and take-together); either order looks one up.
    const pairs = new Map<string, CoursePair>();
    for (const pair of takeTogetherPairs(input.courses, graph, input.takeTogether)) {
      if (pair.weight === 0) continue;
      pairs.set(pairKey(pair.a, pair.b), pair);
      pairs.set(pairKey(pair.b, pair.a), pair);
    }
    const sectionsOf = (course: CourseId) => input.sections.filter((s) => s.course === course).length;

    const placed: Placed[] = [...schedule].map(([id, value]) => ({ section: mustGet(problem.sectionById, id), value }));
    const violations: Violation[] = [];
    // Every pair once: each section with every section after it.
    placed.forEach((a, i) => {
      for (const b of placed.slice(i + 1)) {
        const pair = pairs.get(pairKey(a.section.course, b.section.course));
        if (pair === undefined) continue;
        if (!weeklyTimesOverlap(mustGet(problem.slotById, a.value.slot), mustGet(problem.slotById, b.value.slot))) continue;
        violations.push({
          constraint: "takeTogetherOverlap",
          kind: "soft",
          sections: [a.section.id, b.section.id],
          cost: pair.weight / (sectionsOf(a.section.course) * sectionsOf(b.section.course)),
          message:
            `${a.section.id} and ${b.section.id} meet ${whenTheyMeet(a, b)}; students often take ` +
            `${a.section.course} and ${b.section.course} together (${pair.reason})`,
        });
      }
    });
    return violations;
  },

  localCost(sectionId, value, schedule, problem) {
    const me = mustGet(problem.sectionById, sectionId);
    const partners = mustGet(problem.pairWeight, me.course);
    if (partners.size === 0) return 0;
    const overlaps = mustGet(problem.overlapping, value.slot);
    const mySections = mustGet(problem.sectionCount, me.course);
    let cost = 0;
    for (const [otherId, otherValue] of schedule) {
      if (otherId === sectionId || !overlaps.has(otherValue.slot)) continue;
      const other = mustGet(problem.sectionById, otherId);
      const weight = partners.get(other.course);
      if (weight !== undefined) cost += weight / (mySections * mustGet(problem.sectionCount, other.course));
    }
    return cost;
  },
};

function pairKey(a: CourseId, b: CourseId): string {
  return `${a}|${b}`;
}
