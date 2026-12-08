import { describe, expect, it } from "vitest";
import ewuCatalog from "../../samples/ewu-catalog.json";
import ewuFall2025 from "../../samples/ewu-fall-2025.json";
import ewuSpring2026 from "../../samples/ewu-spring-2026.json";
import ewuWinter2026 from "../../samples/ewu-winter-2026.json";
import impossible from "../../samples/impossible.json";
import impossibleExpected from "../../samples/impossible.expected.json";
import tiny from "../../samples/tiny.json";
import { checkSchedule } from "../checker/checkSchedule.ts";
import { diffSchedules } from "../compare/diffSchedules.ts";
import { buildProblem } from "../io/buildProblem.ts";
import { validateInput } from "../io/validateInput.ts";
import type { Problem, Schedule } from "../model/types.ts";
import { hardOnly } from "../testing/problem.ts";
import { scheduleCost } from "./cost.ts";
import { diversityPenalty, type DiversityPenalty } from "./diversity.ts";
import { DIVERSITY_WEIGHT, REPAIR_RUNS } from "./limits.ts";
import { prune } from "./prune.ts";
import { solve, type SolveOptions } from "./solve.ts";

/** The whole pipeline from raw input, the way the app will run it. */
function solveRaw(raw: unknown, options: SolveOptions = { seed: 1 }) {
  const { errors, input } = validateInput(raw);
  if (input === null) throw new Error(`input should validate: ${JSON.stringify(errors)}`);
  const problem = buildProblem(input);
  return { problem, result: solve(problem, options) };
}

const tinyWithout = (...starts: string[]) => ({ ...tiny, TimeSlots: tiny.TimeSlots.filter((slot) => !starts.includes(slot.start)) });

// 2 usable slots: 6 places for 9 sections, so the search backs up a lot.
// Fox's preferred MWF 11:00 goes too, or validation rightly reports a slot
// that no longer exists.
const twoSlots = {
  ...tinyWithout("11:00", "14:00", "15:00"),
  Instructors: tiny.Instructors.map((i) => (i.id === "FOX" ? { ...i, preferredSlots: "" } : i)),
};

/**
 * A short repair, for tests about real terms that aren't about how far a
 * full repair gets: a full one takes seconds per term by design (5 s of
 * repair budget, REPAIR_TARGET_SECONDS), and repair never adds hard cost.
 */
const QUICK_REPAIR = { repairCheckBudget: 30_000 };

describe("solve: input -> validateInput -> buildProblem -> solve", () => {
  it.each([
    ["tiny, 5 usable slots", tiny],
    ["tiny, 4 usable slots", tinyWithout("15:00")],
    ["the real ewu-fall-2025 term", { ...ewuCatalog, ...ewuFall2025 }],
    ["the real ewu-winter-2026 term", { ...ewuCatalog, ...ewuWinter2026 }],
    ["the real ewu-spring-2026 term (M2's acceptance case)", { ...ewuCatalog, ...ewuSpring2026 }],
  ] as const)("schedules every section of %s with zero hard violations", (_name, raw) => {
    const { problem, result } = solveRaw(raw, { seed: 1, ...QUICK_REPAIR });
    expect(result.status).toBe("complete");
    expect(result.schedule.size).toBe(problem.input.sections.length);
    expect(hardOnly(result.violations)).toEqual([]);
  });

  it.each([
    ["5 usable slots", 0, tiny],
    ["4 usable slots", 20, tinyWithout("15:00")],
  ] as const)("reaches eng-pathway.md's optimum on tiny with %s (weighted soft cost %i), for every seed", (_name, optimum, raw) => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
      expect(solveRaw(raw, { seed }).result.cost, `seed ${seed}`).toEqual({ hard: 0, soft: optimum });
    }
  });

  it("stops at zero cost, or else keeps the best of REPAIR_RUNS search-and-repair runs", () => {
    expect(solveRaw(tiny).result.runs).toBe(1); // cost 0 on the first run
    expect(solveRaw(tinyWithout("15:00")).result.runs).toBe(REPAIR_RUNS); // 20 is the best there is, but it can't know that
  });

  it("lowers a real term's soft cost below what the search alone finds", () => {
    const raw = { ...ewuCatalog, ...ewuFall2025 };
    const searchOnly = solveRaw(raw, { seed: 1, repairCheckBudget: 0 }).result;
    const repaired = solveRaw(raw, { seed: 1, ...QUICK_REPAIR }).result;
    expect(repaired.cost.hard).toBe(0);
    expect(repaired.cost.soft).toBeLessThan(searchOnly.cost.soft);
  });

  it("reports its cost as the checker scores it, and violations from the checker itself", () => {
    const { problem, result } = solveRaw({ ...ewuCatalog, ...ewuWinter2026 }, { seed: 1, ...QUICK_REPAIR });
    expect(result.violations).toEqual(checkSchedule(result.schedule, problem));
    expect(result.cost).toEqual(scheduleCost(result.schedule, problem));
  });

  it("returns a best-effort schedule at the hard-cost minimum when nothing fits (tiny with 2 slots: 3)", () => {
    // 6 places for 9 sections: 3 sections unscheduled or clashing, either way
    // (both cost 1: PROJECT-CONTEXT, Open Decisions).
    const { problem, result } = solveRaw(twoSlots);
    expect(result.status).toBe("exhausted");
    expect(result.violations).toEqual(checkSchedule(result.schedule, problem));
    expect(hardOnly(result.violations).reduce((sum, v) => sum + v.cost, 0)).toBe(3);
  });

  it("gives the same result for the same seed", () => {
    const raw = { ...ewuCatalog, ...ewuWinter2026 };
    const a = solveRaw(raw, { seed: 9, ...QUICK_REPAIR }).result;
    const b = solveRaw(raw, { seed: 9, ...QUICK_REPAIR }).result;
    expect(JSON.stringify([...a.schedule])).toBe(JSON.stringify([...b.schedule]));
    const counts = (r: typeof a) => [r.searchChecks, r.repairChecks, r.steps, r.attempts, r.runs, r.repairMoves, r.trace.length];
    expect(counts(a)).toEqual(counts(b));
  });

  it("reports an unplaceable section with its reasons, and schedules everything else", () => {
    const noRoomFor101 = { ...tiny, Sections: tiny.Sections.map((s) => (s.id === "ENG 101-01" ? { ...s, enrollment: 100 } : s)) };
    const { result } = solveRaw(noRoomFor101);
    expect(result.status).toBe("complete");
    expect(result.unplaceable).toEqual([
      {
        section: "ENG 101-01",
        reasons: [{ rule: "roomCapacity", count: 108, example: "ENG 101-01 has 100 students, but Hall A seats 80" }],
      },
    ]);
    expect(hardOnly(result.violations).map((v) => `${v.constraint}: ${v.sections.join(", ")}`)).toEqual(["unscheduled: ENG 101-01"]);
  });

  it("traces pruning first, then the search, then the repair, with steps in order", () => {
    const { problem, result } = solveRaw(tinyWithout("15:00"));
    const pruneEvents = prune(problem).events;
    expect(result.trace.slice(0, pruneEvents.length)).toEqual(pruneEvents);
    const phases = result.trace.slice(pruneEvents.length).map((e) => e.phase);
    expect(phases).toEqual([...phases].sort((x, y) => ["backtrack", "repair"].indexOf(x) - ["backtrack", "repair"].indexOf(y)));
    expect(phases).toContain("repair");
    const steps = result.trace.map((e) => e.step);
    expect(steps).toEqual([...steps].sort((x, y) => x - y));
  });

  it("uses forward checking, MRV and the default budget unless told otherwise (M7 turns them off)", () => {
    // Only forward checking rejects a value because another section *would*
    // be left with nothing; plain backtracking only finds out when it gets there.
    const forwardChecked = (result: { trace: { reason: string }[] }) =>
      result.trace.some((event) => event.reason.endsWith("would have no value left"));
    expect(forwardChecked(solveRaw(twoSlots).result)).toBe(true);
    const plain = solveRaw(twoSlots, { seed: 1, forwardChecking: false, mrv: false }).result;
    expect(forwardChecked(plain)).toBe(false);
    expect(solveRaw(tiny, { seed: 1, forwardChecking: false, mrv: false }).result.status).toBe("complete");
    expect(solveRaw(tiny, { seed: 1, searchCheckBudget: 1 }).result.status).toBe("outOfBudget");
  });

  describe("with a diversity penalty (option 2 and later)", () => {
    const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const differentFrom = (problem: Problem, earlier: Schedule, later: Schedule) => diffSchedules(earlier, later, problem).different;

    it("changes nothing when the penalty is zero everywhere (option 1)", () => {
      for (const [raw, extra] of [
        [tinyWithout("15:00"), {}],
        [{ ...ewuCatalog, ...ewuFall2025 }, QUICK_REPAIR],
      ] as const) {
        const plain = solveRaw(raw, { seed: 3, ...extra }).result;
        const zero = solveRaw(raw, { seed: 3, ...extra, penalty: diversityPenalty([], DIVERSITY_WEIGHT) }).result;
        expect(zero).toEqual(plain);
      }
    });

    it.each([
      ["5 usable slots", 0, tiny],
      ["4 usable slots", 20, tinyWithout("15:00")],
    ] as const)("moves every section of tiny with %s away from option 1, at the same real cost (%i), which it reports without the penalty", (_name, optimum, raw) => {
      // A plain reseed already differs in 5-9 of the 9 sections (measured
      // 2026-12-08); with the penalty, every seed tried gives all 9, and the
      // optimum is kept: a take-together overlap costs at least 10 on tiny,
      // far more than a penalty of 1 per section.
      for (const seed of SEEDS) {
        const { problem, result: first } = solveRaw(raw, { seed });
        const { result: second } = solveRaw(raw, { seed: seed + 1, penalty: diversityPenalty([first.schedule], DIVERSITY_WEIGHT) });
        expect(differentFrom(problem, first.schedule, second.schedule), `seed ${seed}`).toBe(9);
        expect(second.cost, `seed ${seed}`).toEqual({ hard: 0, soft: optimum });
      }
    });

    it("reports the real cost, never the penalty (a penalty of 1 on every value: what it minimized is 9 more)", () => {
      const { problem, result } = solveRaw(tiny, { seed: 1, penalty: () => 1 });
      expect(result.cost).toEqual({ hard: 0, soft: 0 });
      expect(result.cost).toEqual(scheduleCost(result.schedule, problem));
    });

    it("orders the search's values by the penalty too (search alone, no repair)", () => {
      const searchOnly = (seed: number, penalty?: DiversityPenalty) => solveRaw(tiny, { seed, repairCheckBudget: 0, penalty });
      const plain: number[] = [];
      for (const seed of SEEDS) {
        const { problem, result: first } = searchOnly(seed);
        const penalized = searchOnly(seed + 1, diversityPenalty([first.schedule], DIVERSITY_WEIGHT)).result;
        expect(differentFrom(problem, first.schedule, penalized.schedule), `seed ${seed}`).toBe(9);
        plain.push(differentFrom(problem, first.schedule, searchOnly(seed + 1).result.schedule));
      }
      expect(Math.min(...plain)).toBeLessThan(9); // without it, some seeds repeat sections
    });
  });

  describe("samples/impossible.json: over-constrained, not invalid", () => {
    it("passes validation with no errors", () => {
      expect(validateInput(impossible).errors).toEqual([]);
    });

    it.each([1, 2, 3])("returns a best-effort schedule at the hand-worked minimum hard cost, without crashing (seed %i)", (seed) => {
      const { problem, result } = solveRaw(impossible, { seed });
      const hard = hardOnly(result.violations);
      expect(hard.reduce((sum, v) => sum + v.cost, 0)).toBe(impossibleExpected.minimumHardCost);
      expect(result.violations).toEqual(checkSchedule(result.schedule, problem)); // every problem listed
      expect(result.unplaceable.map((u) => u.section)).toEqual(impossibleExpected.unplaceable);
      expect(hard.map((v) => v.message)).toContain("ENG 101-01 has no time, room or instructor yet");
    });

    it("explains why ENG 101 can't be placed", () => {
      expect(solveRaw(impossible).result.unplaceable[0].reasons).toEqual([
        { rule: "roomCapacity", count: impossibleExpected.unplaceableCombinations, example: "ENG 101-01 has 100 students, but Hall A seats 80" },
      ]);
    });
  });
});
