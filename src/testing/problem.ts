/**
 * Shared test helpers for anything that works on a Problem or a Schedule
 * (buildProblem, constraints, the checker). Test-only: excluded from
 * coverage, never imported by app code.
 */
import tiny from "../../samples/tiny.json";
import tinyExpected from "../../samples/tiny.expected.json";
import { buildProblem } from "../io/buildProblem.ts";
import { validateInput } from "../io/validateInput.ts";
import type { Problem, Schedule, SectionId, ValidInput, Value } from "../model/types.ts";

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
  const schedule: Schedule = new Map(
    reference.assignments.map(({ section, slot, room, instructor }) => [section, { slot, room, instructor }]),
  );
  return { problem, schedule };
}

/** A copy of `schedule` with one section's slot, room and/or instructor changed. */
export function changed(schedule: Schedule, section: SectionId, changes: Partial<Value>): Schedule {
  const value = schedule.get(section);
  if (!value) throw new Error(`${section} is not in the schedule`);
  return new Map(schedule).set(section, { ...value, ...changes });
}
