import { diffSchedules } from "../compare/diffSchedules.ts";
import type { Problem } from "../model/types.ts";
import { compareCost } from "./cost.ts";
import { diversityPenalty } from "./diversity.ts";
import { DIVERSITY_WEIGHT, OPTION_MIN_DIFFERENCE_PERCENT, OPTION_SOLVES_PER_OPTION } from "./limits.ts";
import { solve, type SolveOptions, type SolveResult } from "./solve.ts";

export interface SolveManyOptions extends Omit<SolveOptions, "penalty"> {
  /** How many options to build (the admin's choice; PLAN's default is 3). */
  count: number;
  /** The base seed: the batch's solves use seed, seed + 1, seed + 2, ... in order. */
  seed: number;
  /**
   * Called with each option as soon as it is kept, in the order they are
   * built (not ranked), and how many are kept so far. For the worker: it
   * shows progress and lets Stop keep the options finished so far.
   */
  onOption?: (option: KeptOption, kept: number) => void;
}

/** One kept option before ranking: a full single solve (its own trace and checked violations), plus its seed. */
export interface KeptOption extends SolveResult {
  /** The seed it was built with. Rebuilding it alone needs the earlier options too: its penalty depends on them. */
  seed: number;
}

/** One option of a ranked batch. */
export interface OptionResult extends KeptOption {
  /** Sections different from the option ranked first (diffSchedules' count); 0 for that option itself. */
  differsFromFirst: number;
}

export interface SolveManyResult {
  /** The options, best first: by real cost (hard, then soft), ties in the order they were built. */
  options: OptionResult[];
  /** Solves made, kept or discarded (at most OPTION_SOLVES_PER_OPTION x count). */
  solves: number;
  /** Results discarded for being too close to an option already kept. */
  discarded: number;
  /** Why there are fewer options than asked for, in plain language; null when there are enough. */
  shortfall: string | null;
}

/**
 * How many sections an option must differ in from every other option, for
 * a problem with this many sections: OPTION_MIN_DIFFERENCE_PERCENT of them,
 * rounded up, and never fewer than 1.
 */
export function minimumDifferent(sections: number): number {
  return Math.max(1, Math.ceil((sections * OPTION_MIN_DIFFERENCE_PERCENT) / 100));
}

/**
 * Several distinct options for one problem (PLAN.md, Multiple results).
 * Only orchestrates: each option is a full solve.ts run.
 *
 * Solves run one after another, each from the next seed. Every solve after
 * the first carries a diversity penalty against the options kept so far,
 * pushing it toward a different schedule. A result that differs from some
 * kept option in fewer than minimumDifferent sections is discarded. It
 * stops with `count` options, or after OPTION_SOLVES_PER_OPTION x count
 * solves, and then says why there are fewer. The options are ranked by
 * real cost; the penalty never counts.
 *
 * Deterministic: the same problem, base seed and count give the same
 * options in the same order.
 */
export function solveMany(problem: Problem, options: SolveManyOptions): SolveManyResult {
  const { count, seed: baseSeed, onOption, ...solveOptions } = options;
  const needed = minimumDifferent(problem.input.sections.length);
  const kept: KeptOption[] = [];
  let solves = 0;
  let discarded = 0;

  while (kept.length < count && solves < OPTION_SOLVES_PER_OPTION * count) {
    const seed = baseSeed + solves;
    solves += 1;
    const penalty = diversityPenalty(
      kept.map((option) => option.schedule),
      DIVERSITY_WEIGHT,
    );
    const result = solve(problem, { ...solveOptions, seed, penalty });
    if (kept.some((option) => diffSchedules(option.schedule, result.schedule, problem).different < needed)) {
      discarded += 1;
      continue;
    }
    const option = { ...result, seed };
    kept.push(option);
    onOption?.(option, kept.length);
  }

  return {
    options: rankOptions(kept, problem),
    solves,
    discarded,
    shortfall:
      kept.length < count
        ? `Only ${kept.length} of the ${count} options asked for could be found. Each option must give at least ${needed} of the ` +
          `${problem.input.sections.length} sections a different time or instructor from every other option, and ${discarded} ` +
          `schedules the solver found did not. This problem may not have ${count} schedules that different.`
        : null,
  };
}

/**
 * Options best first, by real cost (hard, then soft); ties keep the order
 * they were built in (array sort is stable). Each gets its difference from
 * the option ranked first. solveMany ranks its batch with this, and Stop
 * ranks the options finished so far with it, so the two always agree.
 */
export function rankOptions(kept: readonly KeptOption[], problem: Problem): OptionResult[] {
  const ranked = [...kept].sort((a, b) => compareCost(a.cost, b.cost));
  return ranked.map((option) => ({ ...option, differsFromFirst: diffSchedules(ranked[0].schedule, option.schedule, problem).different }));
}
