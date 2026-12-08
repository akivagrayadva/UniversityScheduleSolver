import type { Constraint } from "./constraint.ts";
import { blackoutNever } from "./hard/blackoutNever.ts";
import { conflictGroup } from "./hard/conflictGroup.ts";
import { instructorAvailable } from "./hard/instructorAvailable.ts";
import { instructorClash } from "./hard/instructorClash.ts";
import { instructorMaxLoad } from "./hard/instructorMaxLoad.ts";
import { instructorQualified } from "./hard/instructorQualified.ts";
import { roomCapacity } from "./hard/roomCapacity.ts";
import { roomClash } from "./hard/roomClash.ts";
import { roomFeatures } from "./hard/roomFeatures.ts";
import { roomRestriction } from "./hard/roomRestriction.ts";
import { slotGroup } from "./hard/slotGroup.ts";

/**
 * Every hard constraint, in PLAN.md's table order (unary, then binary,
 * then global). The checker and the solver loop over this list, so a new
 * hard constraint is added here as well as in its own file.
 *
 * Kept out of constraint.ts on purpose: the hard/*.ts files import their
 * factory from constraint.ts, so listing them there would make the two
 * import each other.
 */
export const HARD_CONSTRAINTS: readonly Constraint[] = [
  slotGroup,
  roomCapacity,
  roomFeatures,
  roomRestriction,
  instructorQualified,
  instructorAvailable,
  blackoutNever,
  roomClash,
  instructorClash,
  conflictGroup,
  instructorMaxLoad,
];
