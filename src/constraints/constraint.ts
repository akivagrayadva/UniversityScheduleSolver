import { mustGet } from "../util/maps.ts";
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

/** A soft rule: one the Settings tab can weigh, so its id is a soft id. */
export type SoftConstraint = Constraint & { id: SoftConstraintId; kind: "soft" };

/**
 * What a rule finds wrong with a placement: a message for the admin (cost
 * 1), or, for a soft rule with a cost of its own (e.g. roomFit's empty-seat
 * fraction), the message and that cost. A rule that finds nothing wrong
 * returns null, never a cost of 0.
 */
export type Finding = string | { message: string; cost: number };

function messageOf(finding: Finding): string {
  return typeof finding === "string" ? finding : finding.message;
}

function costOf(finding: Finding): number {
  return typeof finding === "string" ? 1 : finding.cost;
}

/**
 * Builds a unary constraint (one that judges each section alone) from a
 * single test. `problemWith` returns what is wrong with placing `section`
 * at `value`, or null if nothing is.
 *
 * check() reports one violation per placed section that fails, with the
 * finding's cost; localCost() is that cost if the value fails, else 0.
 * Both ask the same question, so for unary rules the agreement test is
 * automatic; their correctness rests on each constraint's own tests.
 */
function unaryConstraint(
  kind: "hard" | "soft",
  id: HardConstraintId | SoftConstraintId,
  problemWith: (section: Section, value: Value, problem: Problem) => Finding | null,
): Constraint {
  return {
    id,
    kind,
    scope: "unary",
    check(schedule, problem) {
      const violations: Violation[] = [];
      for (const [sectionId, value] of schedule) {
        const finding = problemWith(mustGet(problem.sectionById, sectionId), value, problem);
        if (finding !== null) {
          violations.push({ constraint: id, kind, sections: [sectionId], cost: costOf(finding), message: messageOf(finding) });
        }
      }
      return violations;
    },
    localCost(sectionId, value, _schedule, problem) {
      const finding = problemWith(mustGet(problem.sectionById, sectionId), value, problem);
      return finding === null ? 0 : costOf(finding);
    },
  };
}

/** A unary hard rule: every violation costs 1, so `problemWith` returns just the message. */
export function unaryHardConstraint(
  id: HardConstraintId,
  problemWith: (section: Section, value: Value, problem: Problem) => string | null,
): Constraint {
  return unaryConstraint("hard", id, problemWith);
}

/** A unary soft rule: `problemWith` may give a cost other than 1 with its message. */
export function unarySoftConstraint(
  id: SoftConstraintId,
  problemWith: (section: Section, value: Value, problem: Problem) => Finding | null,
): SoftConstraint {
  return { ...unaryConstraint("soft", id, problemWith), id, kind: "soft" };
}

/** A section together with where the schedule puts it. */
export interface Placed {
  section: Section;
  value: Value;
}

/**
 * Builds a binary constraint: one that judges pairs of sections that meet
 * at overlapping times (a shared room, instructor or conflict group; two
 * sections of one course; two take-together courses). `problemWithPair` is
 * only asked about pairs whose slots overlap, and returns what is wrong or
 * null. It must not depend on the order of the pair (neither its answer
 * nor its cost): check() sees each pair once in schedule order, while
 * localCost() always puts its own section first.
 *
 * check() reports one violation per clashing pair, naming both sections,
 * with the finding's cost, and tests overlap the obvious way
 * (weeklyTimesOverlap). localCost() adds up the costs of the clashes one
 * value would cause, using the precomputed `overlapping` table to skip
 * sections that can't clash. A clash then counts in both sections'
 * localCost, which is what the agreement rule expects for two names.
 */
function pairConstraint(
  kind: "hard" | "soft",
  id: HardConstraintId | SoftConstraintId,
  problemWithPair: (a: Placed, b: Placed, problem: Problem) => Finding | null,
): Constraint {
  return {
    id,
    kind,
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
          const finding = problemWithPair(a, b, problem);
          if (finding !== null) {
            const sections = [a.section.id, b.section.id];
            violations.push({ constraint: id, kind, sections, cost: costOf(finding), message: messageOf(finding) });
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
        const finding = problemWithPair(me, other, problem);
        if (finding !== null) cost += costOf(finding);
      }
      return cost;
    },
  };
}

/** A binary hard rule: every clash costs 1, so `problemWithPair` returns just the message. */
export function pairHardConstraint(
  id: HardConstraintId,
  problemWithPair: (a: Placed, b: Placed, problem: Problem) => string | null,
): Constraint {
  return pairConstraint("hard", id, problemWithPair);
}

/** A binary soft rule: `problemWithPair` may give a cost other than 1 with its message. */
export function pairSoftConstraint(
  id: SoftConstraintId,
  problemWithPair: (a: Placed, b: Placed, problem: Problem) => Finding | null,
): SoftConstraint {
  return { ...pairConstraint("soft", id, problemWithPair), id, kind: "soft" };
}

/**
 * When two clashing sections meet, for messages: "at MWF 09:00-09:50" if
 * they share a slot, else "at overlapping times (MWF 09:00-09:50, MW 09:30-10:45)".
 */
export function whenTheyMeet(a: Placed, b: Placed): string {
  if (a.value.slot === b.value.slot) return `at ${a.value.slot}`;
  return `at overlapping times (${a.value.slot}, ${b.value.slot})`;
}
