import { HARD_CONSTRAINTS } from "../constraints/hardConstraints.ts";
import type { Problem, Schedule, SectionId, Value } from "../model/types.ts";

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
}

/**
 * Node consistency (PLAN.md, Solver pipeline step 1): try every (slot,
 * room, instructor) combination for every section against every unary
 * rule, and keep the ones that break none. The plain way on purpose:
 * obviously correct, and the reason counts (next) fall straight out.
 */
export function prune(problem: Problem): PruneResult {
  const everyValue = allValues(problem);
  const domains = new Map<SectionId, Value[]>();
  for (const section of problem.input.sections) {
    const kept: Value[] = [];
    for (const value of everyValue) {
      const broken = UNARY.find((rule) => rule.localCost(section.id, value, NOTHING_PLACED, problem) > 0);
      if (broken === undefined) kept.push(value);
    }
    domains.set(section.id, kept);
  }
  return { domains };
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
