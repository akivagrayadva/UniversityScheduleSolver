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
 * PROVISIONAL: build step 6 replaces this with TARGET_SECONDS_PER_OPTION x
 * the checks per second measured on the benchmark laptop x a safety margin.
 */
export const DEFAULT_CHECK_BUDGET = 1_000_000;
