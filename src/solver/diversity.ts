import { differs } from "../compare/diffSchedules.ts";
import type { Schedule, SectionId, Value } from "../model/types.ts";

/**
 * The diversity penalty for placing one section at one value. It depends on
 * nothing but the section's own value, so how much a move changes it is
 * simply the new value's penalty minus the old one's: exact, with no
 * special case (unlike instructorMaxLoad in cost.ts).
 */
export type DiversityPenalty = (section: SectionId, value: Value) => number;

/** No penalty (option 1, or a lone solve): what is minimized is the schedule's real cost. */
export const NO_PENALTY: DiversityPenalty = () => 0;

/**
 * The penalty that pushes option k away from the options before it
 * (PLAN.md, Multiple results): `weight` for a section placed where some
 * earlier option had it, by `differs` (same slot and instructor; the room
 * does not matter), and 0 otherwise. Charged once per section, however many
 * earlier options it repeats. With no earlier options (option 1) it is
 * always 0.
 *
 * It steers the solver and is not a rule: the checker never reports it and
 * it is never part of an option's reported cost or ranking. The weight is
 * DIVERSITY_WEIGHT (limits.ts).
 */
export function diversityPenalty(earlier: readonly Schedule[], weight: number): DiversityPenalty {
  return (section, value) => (earlier.some((option) => !differs(option.get(section), value)) ? weight : 0);
}
