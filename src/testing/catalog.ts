/**
 * Shared test builders and fixtures for catalogs (courses + Prerequisites
 * rows). Test-only: excluded from coverage, never imported by app code.
 */
import type { Course, CourseId, Level, Prerequisite } from "../model/types.ts";

// ---- Builders --------------------------------------------------------------

/** A course with no level given (0) unless one is passed. */
export const course = (id: CourseId, level: Level = 0): Course => ({ id, level });

/** A Prerequisites row: `c` requires `requires` in an earlier term. */
export const prereq = (c: CourseId, requires: CourseId): Prerequisite => ({ course: c, requires, type: "prereq" });

/** A Prerequisites row: `c` and `requires` are taken in the same term. */
export const coreq = (c: CourseId, requires: CourseId): Prerequisite => ({ course: c, requires, type: "coreq" });

// ---- Biochem example (PLAN.md, Graph facts) --------------------------------

/** BCHM 101 and 102 are coreqs; each has its own prerequisite. */
export const bchmCourses = ["BIO 101", "CHEM 101", "BCHM 101", "BCHM 102"].map((id) => course(id));
export const bchmRows = [
  prereq("BCHM 101", "BIO 101"),
  prereq("BCHM 102", "CHEM 101"),
  coreq("BCHM 101", "BCHM 102"),
];

// ---- ENG pathway (docs/examples/eng-pathway.md, samples/tiny.json) ---------

/** Course number -> course id: eng(201) is "ENG 201". */
export const eng = (n: number): CourseId => `ENG ${n}`;

export const engCourses = [101, 110, 150, 201, 202, 301, 302, 350, 401].map((n) => course(eng(n)));

/** [course, requires] number pairs -> Prerequisites rows. */
const engRows = (pairs: [number, number][]): Prerequisite[] =>
  pairs.map(([c, requires]) => prereq(eng(c), eng(requires)));

/** Each course lists only its most recent prerequisite. */
export const engMostRecent = engRows([
  [150, 101], [201, 101], [202, 201], [301, 201], [350, 201], [302, 301], [401, 301],
]);

/** Each course lists its whole chain. Must give the same results as engMostRecent. */
export const engFullChain = [
  ...engMostRecent,
  ...engRows([[202, 101], [301, 101], [350, 101], [302, 101], [302, 201], [401, 101], [401, 201]]),
];
