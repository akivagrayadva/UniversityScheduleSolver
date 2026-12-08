import type { Priority } from "../model/types.ts";

/**
 * Every tunable number the solver uses, in one place (PROJECT-CONTEXT,
 * Decisions). Change them here, never inside solver code; each says what
 * it controls and how it was chosen.
 */

/**
 * How long one option may take on the benchmark laptop (Intel i5-1334U, on
 * battery: the slow case), in seconds, split between the search and the
 * repair (decided 2026-12-07). With the default 3 options that is about 30
 * seconds behind a progress bar, at worst; a real EWU term takes 3-8
 * seconds (measured 2026-12-08). Each phase's check budget below comes
 * from its share.
 */
export const SEARCH_TARGET_SECONDS = 5;
export const REPAIR_TARGET_SECONDS = 5;
export const TARGET_SECONDS_PER_OPTION = SEARCH_TARGET_SECONDS + REPAIR_TARGET_SECONDS;

/**
 * How many checks the search (backtracking with restarts) may make for one
 * option, over all repair runs. A check is one test of one value: trying
 * it for a section, scoring it, or forward checking re-testing it. Counted,
 * never timed, so the same input and seed always stop at the same point on
 * any machine.
 *
 * Measured 2026-12-01 on the benchmark laptop, on battery, Balanced power
 * plan, after a warm-up run: single attempts that stay trapped (EWU winter,
 * forward checking, no restarts) ran 1.79-1.83 million checks per second.
 * SEARCH_TARGET_SECONDS x the slowest (1,785,334) x 0.8 safety margin =
 * 7.1 million, rounded down. Normal EWU searches take well under a second,
 * so this mostly matters when every attempt is trapped.
 *
 * To re-measure: on battery, after a warm-up run, time single attempts
 * (backtrack with forward checking, no restarts) at 10,000,000 checks for
 * EWU seeds 1-10, keep the ones that end out of budget (which seeds get
 * trapped depends on the data), and set this to SEARCH_TARGET_SECONDS x the
 * slowest of their checks per second x 0.8.
 */
export const SEARCH_CHECK_BUDGET = 7_000_000;

/**
 * How many checks the repair (minConflicts.ts) may make for one option,
 * over all repair runs. A repair check (one candidate value scored with
 * moveDelta, or one section checked for conflicts) asks every rule, so it
 * costs about 27 times a search check: hence a budget of its own.
 *
 * Measured 2026-12-07 on the benchmark laptop, on battery, Balanced power
 * plan, after a warm-up run: repairs of the three EWU terms held at 400,000
 * checks (no stall) ran 66,000-71,000 checks per second.
 * REPAIR_TARGET_SECONDS x the slowest (66,092) x 0.8 = 264,000, rounded
 * down. A repair usually stalls well before this (about 86,000 checks for
 * an EWU term).
 *
 * To re-measure: on battery, after a warm-up run, time minConflicts on EWU
 * terms with a very large stallMovesPerSection and a 400,000-check budget,
 * and set this to REPAIR_TARGET_SECONDS x the slowest checks per second x 0.8.
 */
export const REPAIR_CHECK_BUDGET = 260_000;

/**
 * How many times solve.ts runs search-then-repair, each from a fresh seed,
 * keeping the best result (stopping early at zero cost or when a budget is
 * spent). One repair run can end in a local minimum that no single move
 * escapes; tiny with 4 slots did on 5 of 50 seeds even with the walk, and
 * on none with 4 runs.
 */
export const REPAIR_RUNS = 4;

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
 * stops at zero cost or when the repair budget runs out.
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

/**
 * Multiple results (diversity.ts): the soft cost, per section, of placing
 * a section where an earlier option had it (same slot and instructor).
 * Equal to one Low violation and below one Medium (5) or High (20)
 * violation, so the solver never gives up a whole Medium or High violation
 * for novelty. It can trade fractions of one: a roomFit cost of 0.2 at
 * Medium is also 1. 0 turns the penalty off.
 *
 * Measured 2026-12-08 on battery (option 2 = the next seed, compared with
 * option 1 by diffSchedules; EWU 3 seeds per term, tiny 10):
 *
 *                 sections different from option 1 (median)
 *                 plain reseed   penalty 1   penalty 5   can differ at most
 *   tiny (both)      7-8 of 9       9           9             9
 *   EWU fall        24 of 46       31          32            35
 *   EWU winter      19 of 44       25          26            33
 *   EWU spring      24 of 48       35          36            39
 *
 * Real soft cost moved only within the seed-to-seed noise (EWU medians
 * -8 to +9; tiny's optimum kept every time), and run time not at all. So 1
 * takes the options near the most they can differ; 5 adds about one more
 * section and risks trading more quality. To re-measure: solve option 1,
 * then the next seed with and without the penalty, and compare.
 */
export const DIVERSITY_WEIGHT = 1;

/**
 * Multiple results (solveMany.ts): an option must differ from every other
 * option in at least this percentage of the sections (rounded up, and
 * never fewer than 1), by diffSchedules' count: a new slot or instructor.
 * A result closer than that to one already kept is discarded and the next
 * seed tried. A whole number of percent, so the arithmetic is exact (in
 * floating point, 0.1 x 30 rounds up to 4 sections, not 3).
 *
 * PLAN's starting guess. Measured 2026-12-08 (PLAN.md, Open decisions):
 * plain reseeds of the EWU terms are already 17-67% apart, so this never
 * binds there; it guards small or tight problems.
 */
export const OPTION_MIN_DIFFERENCE_PERCENT = 10;

/**
 * Multiple results: the most solves a batch may make, per option asked
 * for, kept or discarded (decided 2026-12-08). With 3 options that is 6
 * solves: about a minute at worst on the benchmark laptop (10 seconds
 * each), and only when most results are discarded, which on real terms
 * none were.
 */
export const OPTION_SOLVES_PER_OPTION = 2;
