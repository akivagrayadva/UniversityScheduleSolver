import { describe, expect, it } from "vitest";
import { checkSchedule } from "../checker/checkSchedule.ts";
import { HARD_CONSTRAINTS } from "../constraints/hardConstraints.ts";
import type { Problem, Schedule, SectionId, Value } from "../model/types.ts";
import { ewuReference, tinyProblem, tinyReference } from "../testing/problem.ts";
import { mustGet } from "../util/maps.ts";
import { createRng } from "../util/rng.ts";
import { backtrack, forwardCheck, type BacktrackOptions } from "./backtrack.ts";
import { DEFAULT_CHECK_BUDGET } from "./limits.ts";
import { prune } from "./prune.ts";

/** Plain backtracking (seed 1, no soft cost, MRV on, no forward checking), any of them overridden. */
function search(problem: Problem, overrides: Partial<BacktrackOptions> = {}) {
  return backtrack(problem, prune(problem), {
    rng: createRng(1),
    checkBudget: DEFAULT_CHECK_BUDGET,
    score: () => 0,
    mrv: true,
    forwardChecking: false,
    ...overrides,
  });
}

/** The same with forward checking on (M2's real setting). */
const searchFc = (problem: Problem, overrides: Partial<BacktrackOptions> = {}) =>
  search(problem, { forwardChecking: true, ...overrides });

/** samples/tiny.json with only the listed slots. */
const tinyWithSlots = (...ids: string[]) =>
  tinyProblem((input) => ({ ...input, timeSlots: input.timeSlots.filter((slot) => ids.includes(slot.id)) }));

/** Every pruned position, for every section: the live domains before anything is placed. */
const allLive = (domains: ReadonlyMap<SectionId, Value[]>) =>
  new Map([...domains].map(([section, values]) => [section, values.map((_, position) => position)]));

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

describe("forwardCheck", () => {
  const SEARCH_RULES = HARD_CONSTRAINTS.filter((rule) => rule.scope !== "unary");

  /** Places `section` at `value` and forward checks every section not yet in `schedule`. */
  function placeAndCheck(problem: Problem, domains: ReadonlyMap<SectionId, Value[]>, schedule: Schedule, live: ReadonlyMap<SectionId, number[]>, section: SectionId, value: Value) {
    schedule.set(section, value);
    const unassigned = [...domains.keys()].filter((id) => !schedule.has(id));
    return forwardCheck(problem, domains, schedule, live, unassigned, section);
  }

  it("re-tests every live value of every unplaced section once (151 in tiny)", () => {
    const problem = tinyProblem();
    const { domains } = prune(problem);
    const first101 = domains.get("ENG 101-01")?.[0];
    if (!first101) throw new Error("ENG 101-01 should have values");
    // The other eight sections' domains: 5 + 15 + 20 + 30 + 12 + 27 + 27 + 15.
    expect(placeAndCheck(problem, domains, new Map(), allLive(domains), "ENG 101-01", first101).checks).toBe(151);
  });

  it("reports a section left with no value, through a rule between two sections", () => {
    // One slot: ENG 110's only value is Lab C at 9:00 with Adams.
    const problem = tinyWithSlots("MWF 09:00-09:50");
    const { domains } = prune(problem);
    const result = placeAndCheck(problem, domains, new Map(), allLive(domains), "ENG 150-01", {
      slot: "MWF 09:00-09:50",
      room: "Lab C",
      instructor: "BAKER",
    });
    expect(result.emptied).toBe("ENG 110-01");
  });

  it("reports a section left with no value, through an instructor's limit", () => {
    // Only Adams may teach ENG 110; with a limit of 1, ENG 101 taking Adams leaves it nothing.
    const problem = tinyProblem((input) => ({
      ...input,
      instructors: input.instructors.map((i) => (i.id === "ADAMS" ? { ...i, maxSections: 1 } : i)),
    }));
    const { domains } = prune(problem);
    const result = placeAndCheck(problem, domains, new Map(), allLive(domains), "ENG 101-01", {
      slot: "MWF 09:00-09:50",
      room: "Hall A",
      instructor: "ADAMS",
    });
    expect(result.emptied).toBe("ENG 110-01");
  });

  it("keeps every live value legal, and the real choices live, replaying the real winter timetable", () => {
    const { problem, schedule: real } = ewuReference("winter-2026");
    const { domains } = prune(problem);
    const schedule: Schedule = new Map();
    let live: ReadonlyMap<SectionId, number[]> = allLive(domains);
    for (const [section, value] of real) {
      const result = placeAndCheck(problem, domains, schedule, live, section, value);
      expect(result.emptied).toBeNull();
      live = result.live;
      for (const [other, positions] of live) {
        if (schedule.has(other)) continue;
        const values = positions.map((p) => mustGet(domains, other)[p]);
        for (const v of values) expect(SEARCH_RULES.every((rule) => rule.localCost(other, v, schedule, problem) === 0)).toBe(true);
        expect(values).toContainEqual(mustGet(real, other));
      }
    }
  });
});

describe("backtrack with forward checking", () => {
  it("schedules every section of the real ewu-winter-2026 term with seed 1, where plain backtracking thrashes", () => {
    // With the same seed, plain backtracking runs out of budget (above).
    // Not every seed escapes the trap with forward checking alone: about
    // half get caught by an early instructor choice, which is what
    // restarts.ts is for (tested there over many seeds).
    const { problem } = ewuReference("winter-2026");
    const result = searchFc(problem);
    expect(result.status).toBe("complete");
    expect(checkSchedule(result.schedule, problem).map((v) => v.message)).toEqual([]);
  });

  it.each([
    ["tiny fiveSlots", tinyReference("fiveSlots").problem],
    ["tiny fourSlots", tinyReference("fourSlots").problem],
  ] as const)("schedules every section of %s, and the checker agrees", (_name, problem) => {
    const result = searchFc(problem);
    expect(result.status).toBe("complete");
    expect(checkSchedule(result.schedule, problem)).toEqual([]);
  });

  it("counts forward checking's re-tests as checks, on top of one per value tried", () => {
    const result = searchFc(tinyProblem());
    expect(result.checks).toBeGreaterThan(result.steps);
  });

  it("gives the same schedule for the same seed", () => {
    const problem = ewuReference("winter-2026").problem;
    expect(asText(searchFc(problem).schedule)).toBe(asText(searchFc(problem).schedule));
  });

  it("still returns a valid best partial schedule when nothing fits", () => {
    const twoSlots = tinyWithSlots("MWF 09:00-09:50", "MWF 10:00-10:50");
    const result = searchFc(twoSlots);
    expect(result.status).toBe("exhausted");
    expect(result.schedule.size).toBe(6);
    expect(checkSchedule(result.schedule, twoSlots).map((v) => v.constraint)).toEqual(["unscheduled", "unscheduled", "unscheduled"]);
  });

  it("records a value forward checking rejects as placed, then given up, naming the section it would empty", () => {
    const { events } = searchFc(tinyWithSlots("MWF 09:00-09:50", "MWF 10:00-10:50"));
    expect(events.some((e) => e.event === "backtrack" && e.reason.endsWith("would have no value left"))).toBe(true);
  });
});
