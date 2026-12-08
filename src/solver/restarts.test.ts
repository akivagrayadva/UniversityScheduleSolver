import { describe, expect, it } from "vitest";
import { checkSchedule } from "../checker/checkSchedule.ts";
import type { Problem, Schedule } from "../model/types.ts";
import { ewuReference, hardOnly, tinyProblem, type EwuTerm } from "../testing/problem.ts";
import { createRng } from "../util/rng.ts";
import { RESTART_FIRST_ATTEMPT_CHECKS, RESTART_GROWTH } from "./limits.ts";
import { prune } from "./prune.ts";
import { scoreFor, searchWithRestarts, type RestartOptions, type RestartResult } from "./restarts.ts";

/** Restarts with forward checking and MRV on and no score (a seeded shuffle), any overridden. */
function solveWith(problem: Problem, seed: number, overrides: Partial<RestartOptions> = {}) {
  return searchWithRestarts(problem, prune(problem), {
    rng: createRng(seed),
    checkBudget: 10_000_000,
    firstAttemptChecks: RESTART_FIRST_ATTEMPT_CHECKS,
    growth: RESTART_GROWTH,
    mrv: true,
    forwardChecking: true,
    ...overrides,
  });
}

const asText = (schedule: Schedule) => JSON.stringify([...schedule]);
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/** Each real term solved once per seed, shared by the tests below (a few seconds each). */
const runsByTerm = new Map<EwuTerm, RestartResult[]>();
function runs(term: EwuTerm): RestartResult[] {
  let results = runsByTerm.get(term);
  if (!results) {
    const { problem } = ewuReference(term);
    results = SEEDS.map((seed) => solveWith(problem, seed));
    runsByTerm.set(term, results);
  }
  return results;
}

describe("scoreFor", () => {
  it("gives the score to the first attempt only; later attempts shuffle, so they don't all fall into the same trap", () => {
    const score = () => 1;
    expect([scoreFor(1, score), scoreFor(2, score), scoreFor(7, score)]).toEqual([score, undefined, undefined]);
    expect(scoreFor(1, undefined)).toBeUndefined();
  });
});

describe("searchWithRestarts", () => {
  it.each(["fall-2025", "winter-2026", "spring-2026"] as const)(
    "schedules the real ewu-%s term for every one of ten seeds, restarting when an attempt is trapped",
    (term) => {
      const { problem } = ewuReference(term);
      const results = runs(term);
      for (const result of results) {
        expect(result.status).toBe("complete");
        expect(hardOnly(checkSchedule(result.schedule, problem))).toEqual([]);
      }
    },
    30_000, // ten real solves: a few seconds normally, longer under coverage measurement
  );

  it("needed restarts on real data: some of those runs were trapped at first", () => {
    // Which seeds get trapped depends on the data; that some do is the
    // reason restarts exist. Checked over all three terms together.
    const all = (["fall-2025", "winter-2026", "spring-2026"] as const).flatMap((term) => runs(term));
    expect(all.some((result) => result.attempts > 1)).toBe(true);
  }, 30_000);

  it("gives the same schedule, after the same attempts, for the same seed", () => {
    const { problem } = ewuReference("winter-2026");
    const [a, b] = [solveWith(problem, 4), solveWith(problem, 4)];
    expect(asText(a.schedule)).toBe(asText(b.schedule));
    expect([a.attempts, a.checks, a.steps]).toEqual([b.attempts, b.checks, b.steps]);
  });

  it("stops after one attempt when that attempt has tried everything (no restart can do better)", () => {
    // Two slots x three rooms = 6 places for 9 sections.
    const twoSlots = tinyProblem((input) => ({
      ...input,
      timeSlots: input.timeSlots.filter((slot) => ["MWF 09:00-09:50", "MWF 10:00-10:50"].includes(slot.id)),
    }));
    const result = solveWith(twoSlots, 1);
    expect(result.status).toBe("exhausted");
    expect(result.attempts).toBe(1);
    expect(result.schedule.size).toBe(6);
  });

  it("stops when the whole budget is spent, keeping the best partial schedule of any attempt", () => {
    // A clean pass needs about 50,000 checks, so none of these attempts can
    // finish: 5,000, then 7,500, then 11,250, then what is left.
    const { problem } = ewuReference("winter-2026");
    const result = solveWith(problem, 1, { checkBudget: 30_000, firstAttemptChecks: 5_000 });
    expect(result.status).toBe("outOfBudget");
    expect(result.attempts).toBe(4);
    expect(result.schedule.size).toBeGreaterThan(0);
    const partialProblems = hardOnly(checkSchedule(result.schedule, problem)).filter((v) => v.constraint !== "unscheduled");
    expect(partialProblems).toEqual([]);
  });

  it("traces one restart event per abandoned attempt, then the returned attempt, with steps in order", () => {
    const trapped = [...runs("winter-2026"), ...runs("spring-2026")].find((result) => result.attempts > 1);
    if (!trapped) throw new Error("some seed should need a restart (see above)");
    const restarts = trapped.events.filter((e) => e.event === "restart");
    expect(restarts.length).toBe(trapped.attempts - 1);
    expect(restarts[0]).toMatchObject({ phase: "backtrack", event: "restart" });
    expect(restarts[0].section).toBeUndefined();
    expect(restarts[0].reason).toMatch(/^attempt 1 stopped after \d+ checks with \d+ of \d+ sections placed$/);
    const steps = trapped.events.map((e) => e.step);
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
    expect(steps.at(-1)).toBeLessThanOrEqual(trapped.steps);
  });
});
