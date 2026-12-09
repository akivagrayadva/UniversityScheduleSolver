import { describe, expect, it } from "vitest";
import { SOFT_CONSTRAINTS } from "../constraints/softConstraints.ts";
import type { Schedule } from "../model/types.ts";
import { rankOptions } from "../solver/solveMany.ts";
import { keptOption, tinyOptions } from "../testing/options.ts";
import { tinyProblem, tinyReference } from "../testing/problem.ts";
import { mustGet } from "../util/maps.ts";
import {
  NO_FILTER,
  offeredCourses,
  progressText,
  scoreSchedule,
  stoppedResults,
  SUMMARY_COLUMNS,
  summaryRows,
  timetable,
  type GridFilter,
} from "./results.ts";

const OFF = null; // a rule set to Off: the checker does not look at it

describe("summaryRows", () => {
  it("gives each option's hard violations, each rule's own cost, the weighted total and its difference from #1", () => {
    const { problem, result } = tinyOptions();
    expect(summaryRows(result, problem)).toEqual([
      {
        rank: 1,
        hardViolations: 0,
        softCosts: { primeTime: OFF, blackoutAvoid: OFF, instructorPreference: OFF, roomFit: OFF, sectionSpread: OFF, takeTogetherOverlap: 0 },
        weightedSoft: 0,
        differsFromFirst: null,
        differsFromPublished: null,
      },
      {
        rank: 2,
        hardViolations: 0,
        softCosts: { primeTime: OFF, blackoutAvoid: OFF, instructorPreference: OFF, roomFit: OFF, sectionSpread: OFF, takeTogetherOverlap: 1 },
        weightedSoft: 20,
        differsFromFirst: 3,
        differsFromPublished: null,
      },
      {
        rank: 3,
        hardViolations: 1,
        softCosts: { primeTime: OFF, blackoutAvoid: OFF, instructorPreference: OFF, roomFit: OFF, sectionSpread: OFF, takeTogetherOverlap: 0 },
        weightedSoft: 0,
        differsFromFirst: 1,
        differsFromPublished: null,
      },
    ]);
    expect(problem.input.settings.takeTogetherOverlap).toBe("High");
  });

  it("adds up a rule's raw costs, before its priority, once it is switched on", () => {
    // Prime time at Low (1) and room fit at Medium (5). fiveSlots puts ENG
    // 401-01 at MWF 15:00, tiny's one slot outside prime time: raw 1.
    // Room fit is each section's empty fraction: ENG 101-01, 60 in Hall A
    // (80): 0.25; ENG 110-01, 25 in Lab C (30): 1/6; ENG 150-01, 30 in
    // Hall A: 0.625; ENG 201-01, 35 in Hall A: 0.5625; ENG 202-01, 25 in
    // Hall B (40): 0.375; ENG 301-01, 25 in Hall B: 0.375; ENG 302-01, 18
    // in Lab C: 0.4; ENG 350-01, 20 in Hall A: 0.75; ENG 401-01, 15 in
    // Hall A: 0.8125. Sum: 4.3166...
    const problem = tinyProblem((input) => ({
      ...input,
      settings: { ...input.settings, primeTime: "Low", roomFit: "Medium" },
    }));
    const option = keptOption(tinyReference("fiveSlots").schedule, problem, 1);
    const [row] = summaryRows({ options: rankOptions([option], problem), shortfall: null }, problem);
    const roomFit = 0.25 + 1 / 6 + 0.625 + 0.5625 + 0.375 + 0.375 + 0.4 + 0.75 + 0.8125;
    expect(row.softCosts.primeTime).toBe(1);
    expect(row.softCosts.roomFit).toBeCloseTo(roomFit);
    expect(row.weightedSoft).toBeCloseTo(1 * 1 + 5 * roomFit);
  });

  it("has one column per soft rule, in the checker's order", () => {
    expect(SUMMARY_COLUMNS.map((column) => column.id)).toEqual(SOFT_CONSTRAINTS.map((rule) => rule.id));
  });
});

/** Each row of a timetable as start -> section ids per day, empty rows left out. */
function sectionsByRow(schedule: Schedule, filter: GridFilter = NO_FILTER, problem = tinyProblem()) {
  const grid = timetable(schedule, problem, filter);
  return {
    days: grid.days,
    rows: grid.rows
      .filter((row) => row.cells.some((cell) => cell.length > 0))
      .map((row) => [row.start, row.cells.map((cell) => cell.map((placement) => placement.section))]),
    unscheduled: grid.unscheduled,
  };
}

describe("timetable", () => {
  const five = tinyReference("fiveSlots").schedule;

  it("has a column per weekday and a row per start time, each cell listing what meets then", () => {
    const grid = timetable(five, tinyProblem(), NO_FILTER);
    expect(grid.days).toEqual(["M", "T", "W", "R", "F"]);
    // Every start time any slot has, used or not: tiny's six, 09:00 to 15:00 (12:00 unused).
    expect(grid.rows.map((row) => row.start)).toEqual([540, 600, 660, 720, 840, 900]);
    const nine = ["ENG 101-01", "ENG 110-01", "ENG 202-01"];
    expect(sectionsByRow(five).rows).toEqual([
      [540, [nine, [], nine, [], nine]],
      [600, [["ENG 150-01"], [], ["ENG 150-01"], [], ["ENG 150-01"]]],
      [660, [["ENG 201-01", "ENG 301-01", "ENG 302-01"], [], ["ENG 201-01", "ENG 301-01", "ENG 302-01"], [], ["ENG 201-01", "ENG 301-01", "ENG 302-01"]]],
      [840, [["ENG 350-01"], [], ["ENG 350-01"], [], ["ENG 350-01"]]],
      [900, [["ENG 401-01"], [], ["ENG 401-01"], [], ["ENG 401-01"]]],
    ]);
    expect(grid.rows[0].cells[0][0]).toEqual({ section: "ENG 101-01", value: five.get("ENG 101-01"), changed: false });
    expect(grid.unscheduled).toEqual([]);
  });

  it.each<[string, GridFilter, [number, string[]][]]>([
    ["instructor", { ...NO_FILTER, instructor: "CHEN" }, [[540, ["ENG 202-01"]], [660, ["ENG 201-01"]]]],
    ["room", { ...NO_FILTER, room: "Lab C" }, [[540, ["ENG 110-01"]], [660, ["ENG 302-01"]]]],
    ["course", { ...NO_FILTER, course: "ENG 101" }, [[540, ["ENG 101-01"]]]],
    ["room and instructor together", { ...NO_FILTER, room: "Hall A", instructor: "BAKER" }, [[540, ["ENG 101-01"]], [600, ["ENG 150-01"]]]],
  ])("shows only what the %s filter picks", (_name, filter, expected) => {
    // Monday's cell is enough: every tiny slot meets MWF.
    const mondays = sectionsByRow(five, filter).rows.map(([start, cells]) => [start, (cells as string[][])[0]]);
    expect(mondays).toEqual(expected);
  });

  it("lists sections with no place apart, in Sections tab order", () => {
    const partial = new Map(five);
    partial.delete("ENG 401-01");
    partial.delete("ENG 101-01");
    expect(sectionsByRow(partial).unscheduled).toEqual(["ENG 101-01", "ENG 401-01"]);
  });

  it("adds Saturday and Sunday only when some slot meets then", () => {
    const withSaturday = tinyProblem((input) => ({
      ...input,
      timeSlots: [...input.timeSlots, { id: "S 08:00-10:50", group: "SAT", days: ["S"], start: 480, end: 650, primeTime: false }],
    }));
    const grid = timetable(five, withSaturday, NO_FILTER);
    expect(grid.days).toEqual(["M", "T", "W", "R", "F", "S"]);
    expect(grid.rows[0].start).toBe(480);
  });
});

describe("offeredCourses", () => {
  it("lists the courses with sections this term, in catalog order", () => {
    const problem = tinyProblem((input) => ({ ...input, sections: input.sections.filter((s) => s.course !== "ENG 150") }));
    expect(offeredCourses(problem)).toEqual(["ENG 101", "ENG 110", "ENG 201", "ENG 202", "ENG 301", "ENG 302", "ENG 350", "ENG 401"]);
  });
});

describe("with a published timetable to compare", () => {
  // fourSlots stands in for a department's own timetable: valid, but with
  // ENG 150 and ENG 302 overlapping (cost 1, 20 weighted at High).
  const published = () => {
    const { problem } = tinyOptions();
    return scoreSchedule(tinyReference("fourSlots").schedule, problem);
  };

  it("scores it with the same checker and priorities as the options", () => {
    const { problem } = tinyOptions();
    const scored = published();
    expect(scored.cost).toEqual({ hard: 0, soft: 20 });
    expect(scored.violations).toHaveLength(1);
    expect(scored.violations[0].sections).toEqual(["ENG 150-01", "ENG 302-01"]);
    // Pruning's events, so why here? works for it too.
    expect(scored.trace.every((event) => event.event === "prune")).toBe(true);
    expect(scored.trace.length).toBeGreaterThan(0);
    expect(scored.schedule).toEqual(tinyReference("fourSlots").schedule);
    expect(problem.input.settings.takeTogetherOverlap).toBe("High");
  });

  it("puts it first in the summary, and says how far each option is from it", () => {
    // fourSlots against option 1 (fiveSlots): ENG 302, 350 and 401 differ.
    // Option 2 is fourSlots itself: 0. Option 3 (fiveSlots without ENG
    // 401-01): ENG 302 and 350, and ENG 401-01, placed in only one: 3.
    const { problem, result } = tinyOptions();
    const rows = summaryRows(result, problem, published());
    expect(rows.map((row) => [row.rank, row.weightedSoft, row.differsFromFirst, row.differsFromPublished])).toEqual([
      [null, 20, 3, null],
      [1, 0, null, 3],
      [2, 20, 3, 0],
      [3, 0, 1, 3],
    ]);
    expect(rows[0].softCosts.takeTogetherOverlap).toBe(1);
  });

  it("still has its row when no option was finished, with nothing to differ from", () => {
    const { problem } = tinyOptions();
    const rows = summaryRows({ options: [], shortfall: "Stopped." }, problem, published());
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ rank: null, differsFromFirst: null, differsFromPublished: null });
  });

  it("marks each placement whose time or instructor differs from it (a room alone is not a change)", () => {
    const five = tinyReference("fiveSlots").schedule;
    const four = new Map(tinyReference("fourSlots").schedule);
    // Same time and instructor, another room: not marked.
    four.set("ENG 101-01", { ...mustGet(five, "ENG 101-01"), room: "Hall B" });
    const grid = timetable(five, tinyProblem(), NO_FILTER, four);
    const changed = new Set(grid.rows.flatMap((row) => row.cells[0]).filter((p) => p.changed).map((p) => p.section));
    expect(changed).toEqual(new Set(["ENG 302-01", "ENG 350-01", "ENG 401-01"]));
  });
});

describe("progressText", () => {
  it.each([
    [0, 3, "Building option 1 of 3..."],
    [2, 3, "Building option 3 of 3..."],
    // All kept, the batch's done message not yet in: still the last one.
    [3, 3, "Building option 3 of 3..."],
    [0, 1, "Building option 1 of 1..."],
  ])("with %i kept of %i: %s", (kept, count, text) => {
    expect(progressText(kept, count)).toBe(text);
  });
});

describe("stoppedResults", () => {
  it("ranks the options finished before Stop, as a finished batch would, and says it was stopped", () => {
    const problem = tinyProblem();
    const five = tinyReference("fiveSlots").schedule;
    const unplaced = new Map(five);
    unplaced.delete("ENG 401-01");
    const kept = [keptOption(unplaced, problem, 1), keptOption(five, problem, 2)];
    const stopped = stoppedResults(kept, 3, problem);
    expect(stopped.options).toEqual(rankOptions(kept, problem));
    expect(stopped.options.map((option) => option.seed)).toEqual([2, 1]);
    expect(stopped.shortfall).toBe("Stopped after 2 of the 3 options asked for. These are the ones finished, best first.");
  });

  it("says so when Stop came before the first option was finished", () => {
    expect(stoppedResults([], 3, tinyProblem())).toEqual({
      options: [],
      shortfall: "Stopped before the first of the 3 options asked for was finished.",
    });
  });
});
