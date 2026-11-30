import { mustGet } from "../model/prereqGraph.ts";
import { weeklyTimesOverlap } from "../model/slotOverlap.ts";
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

/** A section together with where the schedule puts it. */
export interface Placed {
  section: Section;
  value: Value;
}

/**
 * Builds a binary hard constraint: one that judges pairs of sections that
 * meet at overlapping times (a shared room, instructor or conflict group).
 * `problemWithPair` is only asked about pairs whose slots overlap, and
 * returns what is wrong, in words, or null. It must not depend on the
 * order of the pair: check() sees each pair once in schedule order, while
 * localCost() always puts its own section first.
 *
 * check() reports one violation (cost 1) per clashing pair, naming both
 * sections, and tests overlap the obvious way (weeklyTimesOverlap).
 * localCost() counts the clashes one value would cause, using the
 * precomputed `overlapping` table to skip sections that can't clash.
 */
export function pairHardConstraint(
  id: HardConstraintId,
  problemWithPair: (a: Placed, b: Placed, problem: Problem) => string | null,
): Constraint {
  return {
    id,
    kind: "hard",
    scope: "binary",
    check(schedule, problem) {
      const placed: Placed[] = [...schedule].map(([sectionId, value]) => ({
        section: mustGet(problem.sectionById, sectionId),
        value,
      }));
      const violations: Violation[] = [];
      // Every pair once: each section with every section after it.
      placed.forEach((a, i) => {
        for (const b of placed.slice(i + 1)) {
          const slotA = mustGet(problem.slotById, a.value.slot);
          const slotB = mustGet(problem.slotById, b.value.slot);
          if (!weeklyTimesOverlap(slotA, slotB)) continue;
          const message = problemWithPair(a, b, problem);
          if (message !== null) {
            violations.push({ constraint: id, kind: "hard", sections: [a.section.id, b.section.id], cost: 1, message });
          }
        }
      });
      return violations;
    },
    localCost(sectionId, value, schedule, problem) {
      const me: Placed = { section: mustGet(problem.sectionById, sectionId), value };
      const overlaps = mustGet(problem.overlapping, value.slot);
      let cost = 0;
      for (const [otherId, otherValue] of schedule) {
        if (otherId === sectionId || !overlaps.has(otherValue.slot)) continue;
        const other: Placed = { section: mustGet(problem.sectionById, otherId), value: otherValue };
        if (problemWithPair(me, other, problem) !== null) cost += 1;
      }
      return cost;
    },
  };
}

/**
 * When two clashing sections meet, for messages: "at MWF 09:00-09:50" if
 * they share a slot, else "at overlapping times (MWF 09:00-09:50, MW 09:30-10:45)".
 */
export function whenTheyMeet(a: Placed, b: Placed): string {
  if (a.value.slot === b.value.slot) return `at ${a.value.slot}`;
  return `at overlapping times (${a.value.slot}, ${b.value.slot})`;
}
