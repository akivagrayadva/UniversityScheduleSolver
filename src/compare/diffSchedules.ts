import type { Problem, Schedule, SectionId, Value } from "../model/types.ts";

/** One section whose value is not identical in two schedules. */
export interface SectionChange {
  section: SectionId;
  /** Its value in each schedule; undefined = unscheduled there. */
  a: Value | undefined;
  b: Value | undefined;
}

export interface ScheduleDiff {
  /** Every section whose value changed at all (room-only changes included), in Sections tab order. */
  changes: SectionChange[];
  /** How many of those count as different (see `differs`). */
  different: number;
}

/**
 * Whether a section counts as different between two options (PLAN.md,
 * Multiple results): its slot or its instructor changed, or it is placed in
 * only one. A room-only change does not count: to a department meeting the
 * same course at the same time with the same instructor is the same
 * schedule, and rooms of one size are often interchangeable (every EWU room
 * has the stand-in capacity 40), so counting rooms would let options
 * "differ" by room shuffles alone.
 *
 * The one definition of "different": the 10% rule, the diversity penalty
 * and "Differs from #1" all use it, so they always agree.
 */
export function differs(a: Value | undefined, b: Value | undefined): boolean {
  if (a === undefined || b === undefined) return a !== b;
  return a.slot !== b.slot || a.instructor !== b.instructor;
}

/**
 * The sections that differ between two schedules of one problem. Every
 * change is listed (for showing what moved); `different` counts only the
 * ones `differs` counts. A section unscheduled in both is no change.
 */
export function diffSchedules(a: Schedule, b: Schedule, problem: Problem): ScheduleDiff {
  const changes: SectionChange[] = [];
  let different = 0;
  for (const { id: section } of problem.input.sections) {
    const valueA = a.get(section);
    const valueB = b.get(section);
    if (identical(valueA, valueB)) continue;
    changes.push({ section, a: valueA, b: valueB });
    if (differs(valueA, valueB)) different += 1;
  }
  return { changes, different };
}

function identical(a: Value | undefined, b: Value | undefined): boolean {
  if (a === undefined || b === undefined) return a === b;
  return a.slot === b.slot && a.room === b.room && a.instructor === b.instructor;
}
