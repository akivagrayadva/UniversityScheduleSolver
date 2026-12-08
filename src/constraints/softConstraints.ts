import type { SoftConstraint } from "./constraint.ts";
import { blackoutAvoid } from "./soft/blackoutAvoid.ts";
import { instructorPreference } from "./soft/instructorPreference.ts";
import { primeTime } from "./soft/primeTime.ts";
import { roomFit } from "./soft/roomFit.ts";
import { sectionSpread } from "./soft/sectionSpread.ts";
import { takeTogetherOverlap } from "./soft/takeTogetherOverlap.ts";

/**
 * Every soft constraint, in PLAN.md's table order (the same order as
 * DEFAULT_SETTINGS, so Settings and this list line up). The checker and
 * cost.ts loop over this list, so a new soft constraint is added here as
 * well as in its own file and in the Settings defaults.
 *
 * Kept out of constraint.ts for the same reason as HARD_CONSTRAINTS: the
 * soft/*.ts files import their factory from constraint.ts.
 */
export const SOFT_CONSTRAINTS: readonly SoftConstraint[] = [
  primeTime,
  blackoutAvoid,
  instructorPreference,
  roomFit,
  sectionSpread,
  takeTogetherOverlap,
];
