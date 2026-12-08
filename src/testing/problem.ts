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
import { mustGet } from "../util/maps.ts";
import { createRng } from "../util/rng.ts";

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

// ---- Schedules for invariant tests -------------------------------------------

/**
 * Tiny with something for every rule to find: plain tiny has one section per
 * course (sectionSpread never fires), no Avoid window, no restricted room
 * and no conflict group.
 */
export function richTinyProblem(): Problem {
  return tinyProblem((input) => {
    const byId = new Map(input.sections.map((s) => [s.id, s]));
    const copy = (id: string, newId: string) => ({ ...mustGet(byId, id), id: newId });
    return {
      ...input,
      sections: [...input.sections, copy("ENG 201-01", "ENG 201-02"), copy("ENG 202-01", "ENG 202-02"), copy("ENG 202-01", "ENG 202-03")],
      // A slot of another group (slotGroup) that partly overlaps MWF 11:00 and 12:00.
      timeSlots: [...input.timeSlots, { id: "MW 11:30-12:45", group: "MW75", days: ["M", "W"], start: 690, end: 765, primeTime: true }],
      blackouts: [...input.blackouts, { name: "Lunch", days: ["M", "W", "F"], start: 660, end: 720, rule: "Avoid" }], // blackoutAvoid
      rooms: input.rooms.map((room) => (room.id === "Lab C" ? { ...room, restrictedTo: ["ENG 110"] } : room)), // roomRestriction
      conflictGroups: [{ id: "Cohort", sections: ["ENG 202-01", "ENG 202-02", "ENG 350-01"] }], // conflictGroup
    };
  });
}

/** Every section, placed at a random (slot, room, instructor) from all of them, or left unplaced about 1 time in 8. */
export function randomSchedule(problem: Problem, seed: number): Schedule {
  const rng = createRng(seed);
  const { sections, timeSlots, rooms, instructors } = problem.input;
  const schedule: Schedule = new Map();
  for (const section of sections) {
    if (rng.int(8) === 0) continue;
    schedule.set(section.id, { slot: rng.pick(timeSlots).id, room: rng.pick(rooms).id, instructor: rng.pick(instructors).id });
  }
  return schedule;
}

/** A copy of a real timetable with `moves` sections sent to random values. */
export function shaken(problem: Problem, schedule: Schedule, seed: number, moves: number): Schedule {
  const rng = createRng(seed);
  const copy = new Map(schedule);
  const { timeSlots, rooms, instructors } = problem.input;
  for (let i = 0; i < moves; i++) {
    copy.set(rng.pick([...copy.keys()]), { slot: rng.pick(timeSlots).id, room: rng.pick(rooms).id, instructor: rng.pick(instructors).id });
  }
  return copy;
}
