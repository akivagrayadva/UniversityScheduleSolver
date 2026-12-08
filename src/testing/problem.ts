/**
 * Shared test helpers for anything that works on a Problem or a Schedule
 * (buildProblem, constraints, the checker). Test-only: excluded from
 * coverage, never imported by app code.
 */
import ewuCatalog from "../../samples/ewu-catalog.json";
import ewuFall2025Expected from "../../samples/ewu-fall-2025.expected.json";
import ewuFall2025 from "../../samples/ewu-fall-2025.json";
import ewuSpring2026Expected from "../../samples/ewu-spring-2026.expected.json";
import ewuSpring2026 from "../../samples/ewu-spring-2026.json";
import ewuWinter2026Expected from "../../samples/ewu-winter-2026.expected.json";
import ewuWinter2026 from "../../samples/ewu-winter-2026.json";
import tiny from "../../samples/tiny.json";
import tinyExpected from "../../samples/tiny.expected.json";
import { buildProblem } from "../io/buildProblem.ts";
import { validateInput } from "../io/validateInput.ts";
import type { Problem, Schedule, SectionId, ValidInput, Value, Violation } from "../model/types.ts";

/** samples/tiny.json, validated. */
export function tinyInput(): ValidInput {
  const { input } = validateInput(tiny);
  if (input === null) throw new Error("samples/tiny.json should validate");
  return input;
}

/**
 * samples/tiny.json as a Problem. `edit` may change the validated input
 * first, e.g. to add a slot or restrict a room for one test.
 */
export function tinyProblem(edit: (input: ValidInput) => ValidInput = (input) => input): Problem {
  return buildProblem(edit(tinyInput()));
}

export type ReferenceName = "fiveSlots" | "fourSlots";

/**
 * One of tiny.expected.json's reference schedules, with the Problem it was
 * made for (its removeSlots taken out of TimeSlots). Both are fully valid:
 * every section placed, zero hard violations.
 */
export function tinyReference(name: ReferenceName): { problem: Problem; schedule: Schedule } {
  const reference = tinyExpected.schedules.find((s) => s.name === name);
  if (!reference) throw new Error(`no reference schedule named ${name}`);
  const removed = new Set(reference.removeSlots);
  const problem = tinyProblem((input) => ({
    ...input,
    timeSlots: input.timeSlots.filter((slot) => !removed.has(slot.id)),
  }));
  return { problem, schedule: toSchedule(reference.assignments) };
}

/** An expected file's assignment list as a Schedule. */
function toSchedule(assignments: { section: SectionId; slot: string; room: string; instructor: string }[]): Schedule {
  return new Map(assignments.map(({ section, slot, room, instructor }) => [section, { slot, room, instructor }]));
}

/**
 * The real department's terms (docs/examples/ewu-2025-26.md): each is the
 * shared samples/ewu-catalog.json plus that term's tabs, with the timetable
 * the department published as its expected file.
 */
const EWU_TERMS = {
  "fall-2025": { tabs: ewuFall2025, expected: ewuFall2025Expected },
  "winter-2026": { tabs: ewuWinter2026, expected: ewuWinter2026Expected },
  "spring-2026": { tabs: ewuSpring2026, expected: ewuSpring2026Expected },
};

export type EwuTerm = keyof typeof EWU_TERMS;

/** One real term (catalogue + term tabs), validated. */
export function ewuInput(term: EwuTerm): ValidInput {
  const { input } = validateInput({ ...ewuCatalog, ...EWU_TERMS[term].tabs });
  if (input === null) throw new Error(`samples/ewu-catalog.json + ewu-${term}.json should validate`);
  return input;
}

/** One real term's published timetable, with the Problem it belongs to. */
export function ewuReference(term: EwuTerm): { problem: Problem; schedule: Schedule } {
  return { problem: buildProblem(ewuInput(term)), schedule: toSchedule(EWU_TERMS[term].expected.assignments) };
}

/**
 * Only the hard violations (unscheduled sections included). For tests about
 * whether a schedule is valid, now that the checker also reports soft costs.
 */
export function hardOnly(violations: Violation[]): Violation[] {
  return violations.filter((violation) => violation.kind === "hard");
}

/** A copy of `schedule` with one section's slot, room and/or instructor changed. */
export function changed(schedule: Schedule, section: SectionId, changes: Partial<Value>): Schedule {
  const value = schedule.get(section);
  if (!value) throw new Error(`${section} is not in the schedule`);
  return new Map(schedule).set(section, { ...value, ...changes });
}
