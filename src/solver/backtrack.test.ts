import { describe, expect, it } from "vitest";
import { checkSchedule } from "../checker/checkSchedule.ts";
import type { Problem, Schedule } from "../model/types.ts";
import { ewuReference, tinyProblem, tinyReference } from "../testing/problem.ts";
import { createRng } from "../util/rng.ts";
import { backtrack, type BacktrackOptions } from "./backtrack.ts";
import { DEFAULT_CHECK_BUDGET } from "./limits.ts";
import { prune } from "./prune.ts";

/** Backtracking with M2's defaults (seed 1, no soft cost, MRV on), any of them overridden. */
function search(problem: Problem, overrides: Partial<BacktrackOptions> = {}) {
  return backtrack(problem, prune(problem), {
    rng: createRng(1),
    checkBudget: DEFAULT_CHECK_BUDGET,
    score: () => 0,
    mrv: true,
    ...overrides,
  });
}

const asText = (schedule: Schedule) => JSON.stringify([...schedule]);

describe("backtrack (plain: no forward checking yet)", () => {
  it.each(["fiveSlots", "fourSlots"] as const)("schedules every tiny section (%s), and the checker agrees", (name) => {
    const { problem } = tinyReference(name);
    const result = search(problem);
    expect(result.status).toBe("complete");
    expect(result.schedule.size).toBe(9);
    expect(checkSchedule(result.schedule, problem)).toEqual([]);
  });

  it("schedules every section of the real ewu-fall-2025 term, and the checker agrees", () => {
    const { problem } = ewuReference("fall-2025");
    const result = search(problem);
    expect(result.status).toBe("complete");
    expect(checkSchedule(result.schedule, problem).map((v) => v.message)).toEqual([]);
  });

  it("thrashes on the real ewu-winter-2026 term, which is why forward checking exists", () => {
    // Only I02 and I07 may teach CSCD 240, which comes last in the order.
    // I02 is full, and an early choice gives I07 a section someone else
    // could teach (CYBR 101), using up I07's last slot. Plain backtracking
    // only revisits the latest choice, so it never gets back that far.
    // Forward checking sees CSCD 240 lose its last instructor at the moment
    // of the early choice (build step 6 adds that test).
    const { problem } = ewuReference("winter-2026");
    const result = search(problem, { checkBudget: 100_000 });
    expect(result.status).toBe("outOfBudget");
    expect(result.schedule.has("CSCD 240-01")).toBe(false);
  });

  it("gives the same schedule for the same seed", () => {
    const problem = tinyProblem();
    expect(asText(search(problem, { rng: createRng(7) }).schedule)).toBe(asText(search(problem, { rng: createRng(7) }).schedule));
  });

  it("finds different schedules for different seeds", () => {
    const problem = tinyProblem();
    const schedules = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((seed) => asText(search(problem, { rng: createRng(seed) }).schedule)));
    expect(schedules.size).toBeGreaterThan(1);
  });

  it("stops when the check budget runs out, keeping what it placed", () => {
    const result = search(tinyProblem(), { checkBudget: 1 });
    expect(result.status).toBe("outOfBudget");
    expect(result.checks).toBe(1);
    expect(result.schedule.size).toBe(1);
  });

  it("returns the best partial schedule when nothing fits (worked by hand)", () => {
    // Two slots x three rooms = 6 places for 9 sections. The first six in
    // the order (110, 301, 101, 401, 150, 201) fit; 302 never does.
    const twoSlots = tinyProblem((input) => ({
      ...input,
      timeSlots: input.timeSlots.filter((slot) => ["MWF 09:00-09:50", "MWF 10:00-10:50"].includes(slot.id)),
    }));
    const result = search(twoSlots);
    expect(result.status).toBe("exhausted");
    expect(result.schedule.size).toBe(6);
    expect(checkSchedule(result.schedule, twoSlots).map((v) => `${v.constraint}: ${v.sections.join(", ")}`)).toEqual([
      "unscheduled: ENG 202-01",
      "unscheduled: ENG 302-01",
      "unscheduled: ENG 350-01",
    ]);
  });

  it("leaves unplaceable sections out of the search and schedules the rest", () => {
    const noRoomFor101 = tinyProblem((input) => ({
      ...input,
      sections: input.sections.map((s) => (s.id === "ENG 101-01" ? { ...s, enrollment: 100 } : s)),
    }));
    const result = search(noRoomFor101);
    expect(result.status).toBe("complete");
    expect(result.schedule.has("ENG 101-01")).toBe(false);
    expect(result.schedule.size).toBe(8);
  });

  it("counts one check and one step per value tried (no forward checking yet)", () => {
    const result = search(tinyProblem());
    expect(result.checks).toBe(result.steps);
    expect(result.steps).toBeGreaterThanOrEqual(9);
  });

  it("traces every value placed and every value given up, numbered by step", () => {
    const twoSlots = tinyProblem((input) => ({
      ...input,
      timeSlots: input.timeSlots.filter((slot) => ["MWF 09:00-09:50", "MWF 10:00-10:50"].includes(slot.id)),
    }));
    const { events, steps } = search(twoSlots);
    expect(events[0]).toMatchObject({ step: 1, phase: "backtrack", event: "assign", section: "ENG 110-01" });
    const backtracks = events.filter((e) => e.event === "backtrack");
    expect(backtracks.length).toBeGreaterThan(0);
    expect(backtracks[0].reason).toBe("ENG 302-01 had no value left");
    const stepsSeen = events.map((e) => e.step);
    expect(stepsSeen).toEqual([...stepsSeen].sort((a, b) => a - b));
    expect(stepsSeen.at(-1)).toBeLessThanOrEqual(steps);
  });
});
