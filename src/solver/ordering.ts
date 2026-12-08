import type { CourseId, InstructorId, Problem, RoomId, SectionId, TimeSlotId, Value } from "../model/types.ts";
import { mustGet } from "../util/maps.ts";
import type { Rng } from "../util/rng.ts";

/**
 * What the section order uses besides the number of values left (PLAN.md,
 * Solver pipeline step 2). Worked out once after pruning; none of it
 * changes during the search.
 */
export interface SectionKey {
  /** The course's depth: deeper courses go first. */
  depth: number;
  /** How many other sections this one could clash with: busier sections go first. */
  degree: number;
  course: CourseId;
}

/**
 * Every section's ordering key. Degree counts the other sections it could
 * clash with: ones that share a conflict group, a possible room or a
 * possible instructor with it, AND have some possible slot overlapping
 * one of its own. Sharing a room at times that never overlap is no clash.
 * It looks at each dimension separately, so it is an upper bound: a quick
 * measure of how busy a section is, not an exact count.
 */
export function sectionKeys(problem: Problem, domains: ReadonlyMap<SectionId, Value[]>): Map<SectionId, SectionKey> {
  const sections = problem.input.sections.map((section) => ({ id: section.id, ...possible(mustGet(domains, section.id)) }));
  const degree = new Map(sections.map((section) => [section.id, 0]));
  sections.forEach((a, i) => {
    for (const b of sections.slice(i + 1)) {
      if (couldClash(a, b, problem)) {
        degree.set(a.id, mustGet(degree, a.id) + 1);
        degree.set(b.id, mustGet(degree, b.id) + 1);
      }
    }
  });
  return new Map(
    problem.input.sections.map((section) => [
      section.id,
      { depth: mustGet(problem.depthOf, section.course), degree: mustGet(degree, section.id), course: section.course },
    ]),
  );
}

/** A section's possible slots, rooms and instructors, each on its own. */
interface Possible {
  id: SectionId;
  slots: Set<TimeSlotId>;
  rooms: Set<RoomId>;
  instructors: Set<InstructorId>;
}

function possible(values: Value[]): Omit<Possible, "id"> {
  return {
    slots: new Set(values.map((value) => value.slot)),
    rooms: new Set(values.map((value) => value.room)),
    instructors: new Set(values.map((value) => value.instructor)),
  };
}

function couldClash(a: Possible, b: Possible, problem: Problem): boolean {
  const competeFor =
    sharesAny(a.rooms, b.rooms) ||
    sharesAny(a.instructors, b.instructors) ||
    mustGet(problem.conflictGroupsOf, a.id).some((group) => group.sections.includes(b.id));
  return competeFor && [...a.slots].some((slot) => sharesAny(mustGet(problem.overlapping, slot), b.slots));
}

function sharesAny<T>(a: ReadonlySet<T>, b: ReadonlySet<T>): boolean {
  return [...a].some((item) => b.has(item));
}

/**
 * The section to place next, or undefined if none are left. In order:
 * fewest values left (MRV; off for M7's comparison), deepest course,
 * highest degree, course id, section id. Never random.
 */
export function nextSection(
  unassigned: readonly SectionId[],
  liveSize: ReadonlyMap<SectionId, number>,
  keys: ReadonlyMap<SectionId, SectionKey>,
  options: { mrv: boolean },
): SectionId | undefined {
  const goesFirst = (a: SectionId, b: SectionId): number => {
    const ka = mustGet(keys, a);
    const kb = mustGet(keys, b);
    return (
      (options.mrv ? mustGet(liveSize, a) - mustGet(liveSize, b) : 0) ||
      kb.depth - ka.depth ||
      kb.degree - ka.degree ||
      compareText(ka.course, kb.course) ||
      compareText(a, b)
    );
  };
  return unassigned.reduce<SectionId | undefined>(
    (best, section) => (best === undefined || goesFirst(section, best) < 0 ? section : best),
    undefined,
  );
}

/**
 * Plain character order, the same on every machine. (localeCompare
 * depends on the computer's language settings, which would break "same
 * input and seed, same schedule".)
 */
function compareText(a: string, b: string): number {
  if (a < b) return -1;
  return a > b ? 1 : 0;
}

/**
 * The order to try a section's values in: lowest score first, and among
 * equal scores the seeded shuffle's order (the sort is stable). In M2 the
 * score is always 0, so this is the shuffle; M3 passes the soft cost.
 */
export function orderValues<T>(values: readonly T[], score: (value: T) => number, rng: Rng): T[] {
  return rng
    .shuffle(values)
    .map((value) => ({ value, score: score(value) }))
    .sort((a, b) => a.score - b.score)
    .map(({ value }) => value);
}
