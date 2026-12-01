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
  for (const section of problem.input.sections) {
    const kept: Value[] = [];
    const removed = UNARY.map(() => 0); // removed[i]: values whose first broken rule is UNARY[i]
    for (const value of everyValue) {
      const broken = UNARY.findIndex((rule) => rule.localCost(section.id, value, NOTHING_PLACED, problem) > 0);
      if (broken === -1) kept.push(value);
      else removed[broken]++;
    }
    domains.set(section.id, kept);
    UNARY.forEach((rule, i) => {
      if (removed[i] > 0) {
        events.push({ step: 0, phase: "prune", event: "prune", section: section.id, reason: rule.id, count: removed[i] });
      }
    });
  }
  return { domains, events };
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
