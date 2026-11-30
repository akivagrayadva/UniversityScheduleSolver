import { mustGet } from "../model/prereqGraph.ts";
import type {
  HardConstraintId,
  Problem,
  Schedule,
  Section,
  SectionId,
  SoftConstraintId,
  Value,
  Violation,
} from "../model/types.ts";

/**
 * One rule a schedule should follow (PLAN.md, CSP formulation). Each rule
 * is its own file in hard/ or soft/ and exports one of these.
 */
export interface Constraint {
  id: HardConstraintId | SoftConstraintId;
  kind: "hard" | "soft";
  /** unary: one section alone; binary: pairs of sections; global: the whole schedule. */
  scope: "unary" | "binary" | "global";

  /**
   * Every violation in the schedule, written for obviousness, not speed.
   * Used by the checker. Looks only at placed sections (the checker
   * reports unplaced ones itself), and uses only problem.input and the id
   * lookups, never the precomputed tables (PROJECT-CONTEXT, Decisions).
   */
  check(schedule: Schedule, problem: Problem): Violation[];

  /**
   * The total cost of the violations that would involve `section` if it
   * were placed at `value`, with every other section where `schedule`
   * has it (any entry for `section` itself is ignored). Used by the
   * solver; may use the precomputed tables.
   *
   * Agreement rule (tested in M3): summing localCost over every placed
   * section at its own value equals summing, over check()'s violations,
   * each violation's cost times the number of sections it names.
   */
  localCost(section: SectionId, value: Value, schedule: Schedule, problem: Problem): number;
}

/**
 * Builds a unary hard constraint (one that judges each section alone) from
 * a single test. `problemWith` returns what is wrong with placing `section`
 * at `value`, in words for the admin, or null if nothing is.
 *
 * check() reports one violation (cost 1) per placed section that fails;
 * localCost() is 1 if the value fails, else 0. Both ask the same question,
 * so for unary rules the agreement test is automatic; their correctness
 * rests on each constraint's own tests.
 */
export function unaryHardConstraint(
  id: HardConstraintId,
  problemWith: (section: Section, value: Value, problem: Problem) => string | null,
): Constraint {
  return {
    id,
    kind: "hard",
    scope: "unary",
    check(schedule, problem) {
      const violations: Violation[] = [];
      for (const [sectionId, value] of schedule) {
        const message = problemWith(mustGet(problem.sectionById, sectionId), value, problem);
        if (message !== null) violations.push({ constraint: id, kind: "hard", sections: [sectionId], cost: 1, message });
      }
      return violations;
    },
    localCost(sectionId, value, _schedule, problem) {
      return problemWith(mustGet(problem.sectionById, sectionId), value, problem) === null ? 0 : 1;
    },
  };
}
