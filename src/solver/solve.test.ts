import { describe, expect, it } from "vitest";
import ewuCatalog from "../../samples/ewu-catalog.json";
import ewuFall2025 from "../../samples/ewu-fall-2025.json";
import ewuSpring2026 from "../../samples/ewu-spring-2026.json";
import ewuWinter2026 from "../../samples/ewu-winter-2026.json";
import tiny from "../../samples/tiny.json";
import { checkSchedule } from "../checker/checkSchedule.ts";
import { buildProblem } from "../io/buildProblem.ts";
import { validateInput } from "../io/validateInput.ts";
import { hardOnly } from "../testing/problem.ts";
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

describe("solve: input -> validateInput -> buildProblem -> solve", () => {
  it.each([
    ["tiny, 5 usable slots", tiny],
    ["tiny, 4 usable slots", tinyWithout("15:00")],
    ["the real ewu-fall-2025 term", { ...ewuCatalog, ...ewuFall2025 }],
    ["the real ewu-winter-2026 term", { ...ewuCatalog, ...ewuWinter2026 }],
    ["the real ewu-spring-2026 term (M2's acceptance case)", { ...ewuCatalog, ...ewuSpring2026 }],
  ] as const)("schedules every section of %s with zero hard violations", (_name, raw) => {
    const { problem, result } = solveRaw(raw);
    expect(result.status).toBe("complete");
    expect(result.schedule.size).toBe(problem.input.sections.length);
    expect(hardOnly(result.violations)).toEqual([]);
  });

  it("reports violations from the independent checker, not the solver's own bookkeeping", () => {
    const { problem, result } = solveRaw(twoSlots);
    expect(result.status).toBe("exhausted");
    expect(result.violations).toEqual(checkSchedule(result.schedule, problem));
    expect(hardOnly(result.violations).map((v) => v.constraint)).toEqual(["unscheduled", "unscheduled", "unscheduled"]);
  });

  it("gives the same result for the same seed", () => {
    const raw = { ...ewuCatalog, ...ewuWinter2026 };
    const a = solveRaw(raw, { seed: 9 }).result;
    const b = solveRaw(raw, { seed: 9 }).result;
    expect(JSON.stringify([...a.schedule])).toBe(JSON.stringify([...b.schedule]));
    expect([a.checks, a.steps, a.attempts, a.trace.length]).toEqual([b.checks, b.steps, b.attempts, b.trace.length]);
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

  it("traces pruning first, then the search, with steps in order", () => {
    const { problem, result } = solveRaw(tiny);
    const pruneEvents = prune(problem).events;
    expect(result.trace.slice(0, pruneEvents.length)).toEqual(pruneEvents);
    expect(result.trace.slice(pruneEvents.length).every((e) => e.phase === "backtrack")).toBe(true);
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
    expect(solveRaw(tiny, { seed: 1, checkBudget: 1 }).result.status).toBe("outOfBudget");
  });
});
