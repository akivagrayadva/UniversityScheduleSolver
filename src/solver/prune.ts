import type { Constraint } from "../constraints/constraint.ts";
import { HARD_CONSTRAINTS } from "../constraints/hardConstraints.ts";
import type { Problem, Schedule, SectionId, Value } from "../model/types.ts";
import type { TraceEvent } from "../trace/trace.ts";

/** The hard rules that judge one section alone, in HARD_CONSTRAINTS order. */
const UNARY = HARD_CONSTRAINTS.filter((constraint) => constraint.scope === "unary");

/** Unary rules ignore the rest of the schedule, so they are asked against an empty one. */
const NOTHING_PLACED: Schedule = new Map();

export interface PruneResult {
  /**
   * Every section -> the values that break no unary rule, by slot, then
   * room, then instructor, each in tab order. The solver only ever
   * chooses from these.
   */
  domains: Map<SectionId, Value[]>;
  /**
   * Why the rest went: one prune event per section and rule that removed
   * anything, in Sections tab order, then rule order. Each removed value
   * is counted once, under the first rule it breaks, so for every section
   * the counts plus its domain add up to every combination.
   */
  events: TraceEvent[];
  /** Sections left with no value at all, in Sections tab order. The solver leaves them unscheduled. */
  unplaceable: Unplaceable[];
}

/** A section no (slot, room, instructor) combination can hold, and why. */
export interface Unplaceable {
  section: SectionId;
  /**
   * One per rule that removed values, in rule order. `example` is the
   * rule's own message (from check()) for the first value it removed, so
   * the admin reads a real case, e.g. "ENG 101-01 has 100 students, but
   * Hall A seats 80". Several reasons mean only the combination is
   * impossible: no room is both big enough and equipped.
   */
  reasons: { rule: Constraint["id"]; count: number; example: string }[];
}

/**
 * Node consistency (PLAN.md, Solver pipeline step 1): try every (slot,
 * room, instructor) combination for every section against every unary
 * rule, and keep the ones that break none. The plain way on purpose:
 * obviously correct, and the reason counts fall straight out.
 */
export function prune(problem: Problem): PruneResult {
  const everyValue = allValues(problem);
  const domains = new Map<SectionId, Value[]>();
  const events: TraceEvent[] = [];
  const unplaceable: Unplaceable[] = [];
  for (const section of problem.input.sections) {
    const kept: Value[] = [];
    const removed = UNARY.map(() => 0); // removed[i]: values whose first broken rule is UNARY[i]
    const firstRemoved: Value[] = []; // firstRemoved[i]: the first of those, for the example message
    for (const value of everyValue) {
      const broken = UNARY.findIndex((rule) => rule.localCost(section.id, value, NOTHING_PLACED, problem) > 0);
      if (broken === -1) {
        kept.push(value);
      } else {
        removed[broken]++;
        firstRemoved[broken] ??= value;
      }
    }
    domains.set(section.id, kept);

    const reasons: Unplaceable["reasons"] = [];
    UNARY.forEach((rule, i) => {
      if (removed[i] === 0) return;
      events.push({ step: 0, phase: "prune", event: "prune", section: section.id, reason: rule.id, count: removed[i] });
      if (kept.length === 0) {
        reasons.push({ rule: rule.id, count: removed[i], example: exampleMessage(rule, section.id, firstRemoved[i], problem) });
      }
    });
    if (kept.length === 0) unplaceable.push({ section: section.id, reasons });
  }
  return { domains, events, unplaceable };
}

/**
 * The admin-facing message `rule` gives for placing `section` at `value`,
 * asked through check(). The value was removed because the rule's
 * localCost was above 0, so check() must report it; if not, the two
 * disagree, which is a bug.
 */
export function exampleMessage(rule: Constraint, section: SectionId, value: Value, problem: Problem): string {
  const violation = rule.check(new Map([[section, value]]), problem)[0];
  if (violation === undefined) throw new Error(`${rule.id}: localCost and check() disagree about ${section}`);
  return violation.message;
}

/** Every (slot, room, instructor) combination, by slot, then room, then instructor. */
function allValues(problem: Problem): Value[] {
  const values: Value[] = [];
  for (const slot of problem.input.timeSlots) {
    for (const room of problem.input.rooms) {
      for (const instructor of problem.input.instructors) {
        values.push({ slot: slot.id, room: room.id, instructor: instructor.id });
      }
    }
  }
  return values;
}
