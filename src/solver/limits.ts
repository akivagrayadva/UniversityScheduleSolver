import type { Priority } from "../model/types.ts";

/**
 * Every tunable number the solver uses, in one place (PROJECT-CONTEXT,
 * Decisions). Change them here, never inside solver code; each says what
 * it controls and how it was chosen.
 */

/**
 * How long building one option may take on the benchmark laptop (Intel
 * i5-1334U, on battery: the slow case), in seconds. With the default 3
 * options that is about 30 seconds behind a progress bar. The check budget
 * below is derived from it.
 */
export const TARGET_SECONDS_PER_OPTION = 10;

/**
 * How many checks the search may make for one option. A check is one test
 * of one value: trying it for a section, or forward checking re-testing it.
 * Counted, never timed, so the same input and seed always stop at the same
 * point on any machine.
 *
 * Measured 2026-12-01 on the benchmark laptop, on battery, Balanced power
 * plan, after a warm-up run: single attempts that stay trapped (EWU winter,
 * forward checking, no restarts, with the fall + winter catalogue of that
 * day) ran 1.79-1.83 million checks per second. TARGET_SECONDS_PER_OPTION
 * x the slowest (1,785,334) x 0.8 safety margin = 14.3 million, rounded
 * down. Normal EWU solves with
 * restarts took a median of 0.055 s and at most 1.07 s, so this budget
 * mostly matters when every attempt is trapped.
 *
 * To re-measure: on battery, after a warm-up run, time single attempts
 * (backtrack with forward checking, no restarts) at 10,000,000 checks for
 * EWU seeds 1-10, keep the ones that end out of budget (which seeds get
 * trapped depends on the data), and set this to TARGET_SECONDS_PER_OPTION x
 * the slowest of their checks per second x 0.8.
 */
export const DEFAULT_CHECK_BUDGET = 14_000_000;

/**
 * Restarts (restarts.ts): the first attempt's share of the check budget.
 * On the real EWU terms an attempt either finishes in one clean pass
 * (54,000-72,000 checks with the three-term catalogue) or gets trapped by
 * an early choice and never finishes; this is about 1.5 times a clean
 * pass, so a trapped attempt is abandoned quickly.
 */
export const RESTART_FIRST_ATTEMPT_CHECKS = 100_000;

/**
 * Restarts: each attempt may use this many times the checks of the one
 * before, so a problem that truly needs a long search still gets one, and
 * a first cap that is too small for a larger problem corrects itself.
 */
export const RESTART_GROWTH = 1.5;

/**
 * Cost (cost.ts): how much one unit of each soft rule's cost counts, by
 * the priority the Settings tab gives it (PLAN.md, Soft constraints). High
 * is 4 times Medium and 20 times Low, so a High rule dominates without
 * making lower ones irrelevant. Off rules are skipped entirely.
 */
export const PRIORITY_WEIGHTS: Readonly<Record<Priority, number>> = { Off: 0, Low: 1, Medium: 5, High: 20 };

/**
 * Cost: soft costs closer than this count as equal when two schedules are
 * compared. Soft costs are fractions (room fit, take-together), so two
 * totals that are really equal can differ in the 15th decimal place from
 * adding in a different order; without this, rounding noise would decide
 * which counts as better. Far below any real difference (the smallest
 * nonzero weight is 1).
 */
export const SOFT_COST_EPSILON = 1e-9;

/**
 * Repair (minConflicts.ts): give up after this many moves per section
 * without finding a better schedule. Per section rather than a fixed count,
 * so it scales from tiny (9 sections: 90 moves) to a real term (about 46:
 * about 460) to a whole department, without retuning. The repair also
 * stops at zero cost or when the option's check budget runs out.
 */
export const REPAIR_STALL_MOVES_PER_SECTION = 10;

/**
 * Repair: the chance that a move picks from every placeable section, not
 * only those in a violation. On tiny, repair got stuck when the one move
 * that would free a room belonged to a section with no cost of its own
 * (a free-riding intro course), which is never in a violation. Measured
 * over 50 seeds: without this, 7 (5 slots) and 18 (4 slots) of 50 stopped
 * short of the optimum; at 0.3, 0 and 5; with REPAIR_RUNS as well, 0 and 0.
 * Moves still never raise the cost.
 */
export const REPAIR_WALK_CHANCE = 0.3;
