import { describe, expect, it } from "vitest";
import tinyExpected from "../../samples/tiny.expected.json";
import type { TimeSlot, ValidInput } from "../model/types.ts";
import { ewuInput, tinyInput } from "../testing/problem.ts";
import { buildProblem } from "./buildProblem.ts";

describe("buildProblem on samples/tiny.json", () => {
  const input = tinyInput();
  const problem = buildProblem(input);

  it("keeps the validated input as it was given", () => {
    expect(problem.input).toBe(input);
  });

  it("looks up every section, slot, room and instructor by id", () => {
    expect([problem.sectionById.size, problem.slotById.size, problem.roomById.size, problem.instructorById.size])
      .toEqual([9, 6, 3, 6]);
    expect(problem.sectionById.get("ENG 401-01")?.instructor).toBe("EVANS");
    expect(problem.slotById.get("MWF 15:00-15:50")?.primeTime).toBe(false);
    expect(problem.roomById.get("Hall A")?.capacity).toBe(80);
    expect(problem.instructorById.get("DIAZ")?.unavailableSlots).toEqual(["MWF 09:00-09:50"]);
  });

  it("finds that tiny's slots overlap only themselves", () => {
    expect(problem.overlapping.size).toBe(6);
    for (const [id, overlaps] of problem.overlapping) expect(overlaps).toEqual(new Set([id]));
  });

  it("gives every section an empty list of conflict groups (tiny has none)", () => {
    expect(problem.conflictGroupsOf.size).toBe(9);
    for (const groups of problem.conflictGroupsOf.values()) expect(groups).toEqual([]);
  });

  it("gives every course its depth (tiny.expected.json)", () => {
    expect(Object.fromEntries(problem.depthOf)).toEqual(tinyExpected.depth);
  });

  it("records each take-together pair's weight, looked up from either course (eng-pathway.md)", () => {
    const weight = (a: string, b: string) => problem.pairWeight.get(a)?.get(b);
    expect([weight("ENG 302", "ENG 401"), weight("ENG 401", "ENG 302")]).toEqual([4, 4]);
    expect([weight("ENG 202", "ENG 350"), weight("ENG 150", "ENG 401")]).toEqual([3, 1]);
    expect(weight("ENG 101", "ENG 201")).toBeUndefined(); // sequential: free to overlap
    expect(weight("ENG 110", "ENG 150")).toBeUndefined(); // neutral: 110 is an island
  });

  it("has every course as a key, and the oracle's 14 pairs with total weight 29.5", () => {
    expect(problem.pairWeight.size).toBe(9);
    expect(problem.pairWeight.get("ENG 110")).toEqual(new Map()); // an island has no partners
    const pairs = [...problem.pairWeight].flatMap(([a, partners]) => [...partners].filter(([b]) => a < b));
    expect(pairs.length).toBe(tinyExpected.pairCounts.takeTogether);
    expect(pairs.reduce((sum, [, weight]) => sum + weight, 0)).toBe(tinyExpected.pairCounts.takeTogetherTotalWeight);
  });

  it("counts each course's sections this term (one each in tiny)", () => {
    expect(Object.fromEntries(problem.sectionCount)).toEqual(Object.fromEntries([...problem.depthOf.keys()].map((c) => [c, 1])));
  });
});

describe("buildProblem on a real department (samples/ewu-*)", () => {
  const problem = buildProblem(ewuInput("fall-2025"));

  it("gives every catalogue course a depth, offered this term or not", () => {
    expect(problem.depthOf.size).toBe(165);
    expect(problem.depthOf.get("MATH 114")).toBe(0); // never offered; still in the graph
    expect(problem.depthOf.get("CSCD 490")).toBe(6); // hand-worked in ewu-2025-26.md
  });

  it("counts sections for every catalogue course, 0 when it isn't offered", () => {
    expect(problem.sectionCount.size).toBe(165);
    expect(problem.sectionCount.get("CSCD 110")).toBe(2); // two sections in fall
    expect(problem.sectionCount.get("MATH 114")).toBe(0);
  });

  it("weighs a lab with its lecture as an explicit pair (coreqs), at full weight", () => {
    // Coreqs share a node, so the gap is 0: weight = 1 + depth (CSCD 350 is depth 4).
    expect(problem.pairWeight.get("CSCD 350")?.get("CSCD 350L")).toBe(5);
  });
});

describe("buildProblem on cases tiny.json doesn't have", () => {
  const slot = (id: string, days: TimeSlot["days"], start: number, end: number): TimeSlot => ({
    id, group: "G", days, start, end, primeTime: true,
  });

  const nine = slot("MWF 09:00-09:50", ["M", "W", "F"], 540, 590);
  const nineThirty = slot("MW 09:30-10:45", ["M", "W"], 570, 645); // overlaps nine on M and W
  const tuesday = slot("TR 09:00-10:15", ["T", "R"], 540, 615); // same hours, different days
  const input: ValidInput = {
    ...tinyInput(),
    timeSlots: [nine, nineThirty, tuesday],
    conflictGroups: [
      { id: "Lecture+lab", sections: ["ENG 101-01", "ENG 110-01"] },
      { id: "Cohort", sections: ["ENG 101-01", "ENG 150-01"] },
    ],
  };
  const problem = buildProblem(input);

  it("records which slots overlap, in both directions", () => {
    expect(problem.overlapping.get(nine.id)).toEqual(new Set([nine.id, nineThirty.id]));
    expect(problem.overlapping.get(nineThirty.id)).toEqual(new Set([nine.id, nineThirty.id]));
    expect(problem.overlapping.get(tuesday.id)).toEqual(new Set([tuesday.id]));
  });

  it("lists every conflict group a section is in", () => {
    expect(problem.conflictGroupsOf.get("ENG 101-01")?.map((g) => g.id)).toEqual(["Lecture+lab", "Cohort"]);
    expect(problem.conflictGroupsOf.get("ENG 110-01")?.map((g) => g.id)).toEqual(["Lecture+lab"]);
    expect(problem.conflictGroupsOf.get("ENG 202-01")).toEqual([]);
  });
});
