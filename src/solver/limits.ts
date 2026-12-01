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
 * seeds 2-4, forward checking, no restarts) ran 1.79-1.83 million checks
 * per second. TARGET_SECONDS_PER_OPTION x the slowest (1,785,334) x 0.8
 * safety margin = 14.3 million, rounded down. Normal EWU solves with
 * restarts took a median of 0.055 s and at most 1.07 s, so this budget
 * mostly matters when every attempt is trapped.
 *
 * To re-measure: on battery, time a few single trapped attempts at
 * 10,000,000 checks each (backtrack with forward checking; EWU winter seeds
 * 2-4 are trapped), after a warm-up run, and set this to
 * TARGET_SECONDS_PER_OPTION x the slowest checks per second x 0.8.
 */
export const DEFAULT_CHECK_BUDGET = 14_000_000;

/**
 * Restarts (restarts.ts): the first attempt's share of the check budget.
 * On the real EWU terms an attempt either finishes in one clean pass
 * (50,000-62,000 checks) or gets trapped by an early instructor choice and
 * never finishes; this is about twice a clean pass, so a trapped attempt is
 * abandoned quickly.
 */
export const RESTART_FIRST_ATTEMPT_CHECKS = 100_000;

/**
 * Restarts: each attempt may use this many times the checks of the one
 * before, so a problem that truly needs a long search still gets one, and
 * a first cap that is too small for a larger problem corrects itself.
 */
export const RESTART_GROWTH = 1.5;
