import { SOFT_CONSTRAINTS } from "../constraints/softConstraints.ts";
import { buildPrereqGraph } from "../model/prereqGraph.ts";
import { takeTogetherPairs, type CoursePair, type PairClass } from "../model/takeTogetherPairs.ts";
import type { Settings, SoftConstraintId, ValidInput } from "../model/types.ts";
import type { BatchRequest } from "../worker/runBatch.ts";

/**
 * The Review step's logic (PLAN.md, User interface), kept out of the
 * component so it is tested in plain Node.
 */

// ---- Course pairs ----------------------------------------------------------

/**
 * The course pairs the Review step lists: only pairs of courses offered
 * this term (a real catalogue makes 13,530 pairs, a term about 900),
 * heaviest first, so the pairs that matter most head the list. Ties keep
 * catalog order (the sort is stable).
 */
export function reviewPairs(input: ValidInput): CoursePair[] {
  const offered = new Set(input.sections.map((section) => section.course));
  const graph = buildPrereqGraph(input.courses, input.prerequisites);
  return takeTogetherPairs(input.courses, graph, input.takeTogether)
    .filter((pair) => offered.has(pair.a) && offered.has(pair.b))
    .sort((x, y) => y.weight - x.weight);
}

/** Each pair class in plain language, for the pairs table. */
export const PAIR_CLASS_LABELS: Record<PairClass, string> = {
  explicit: "taken together (your file says so)",
  takeTogether: "could be taken together",
  sequential: "one requires the other",
  neutral: "unrelated",
};

// ---- Priorities ------------------------------------------------------------

/** What each soft rule asks for, in plain language. */
const PRIORITY_LABELS: Record<SoftConstraintId, string> = {
  primeTime: "Prefer prime-time slots",
  blackoutAvoid: "Stay out of Avoid blackout windows",
  instructorPreference: "Give instructors their preferred times",
  roomFit: "Avoid empty seats (small classes in big rooms)",
  sectionSpread: "Spread out sections of the same course",
  takeTogetherOverlap: "Avoid overlaps between courses students take together",
};

/** One priority menu per soft rule, in the order the checker lists them. */
export const PRIORITY_ROWS: readonly { id: SoftConstraintId; label: string }[] = SOFT_CONSTRAINTS.map(({ id }) => ({
  id,
  label: PRIORITY_LABELS[id],
}));

// ---- Run choices -----------------------------------------------------------

/** How many options the admin may ask for (PLAN.md, Multiple results: default 3). */
export const OPTION_COUNT = { min: 1, max: 10, initial: 3 } as const;

/** The seed: the same input, settings and seed always give the same options. */
export const SEED = { min: 0, max: 999_999, initial: 1 } as const;

/**
 * A box's text as a whole number from min to max, or null if it is
 * anything else (blank, a fraction, a sign, an exponent, out of range).
 */
export function readWholeNumber(text: string, min: number, max: number): number | null {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return value >= min && value <= max ? value : null;
}

/**
 * What the worker is asked to do: the loaded input with the admin's
 * priorities in place of the file's. A new object; the loaded input is
 * left as it was.
 */
export function batchRequest(input: ValidInput, settings: Settings, count: number, seed: number): BatchRequest {
  return { input: { ...input, settings }, count, seed };
}
