import { describe, expect, it } from "vitest";
import tiny from "../../samples/tiny.json";
import type { Blackout, TimeSlot, ValidInput } from "../model/types.ts";
import { buildProblem } from "./buildProblem.ts";
import { validateInput } from "./validateInput.ts";

/** samples/tiny.json, validated: the raw -> validateInput -> buildProblem pipeline. */
function tinyInput(): ValidInput {
  const { input } = validateInput(tiny);
  if (input === null) throw new Error("samples/tiny.json should validate");
  return input;
}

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

  it("lists who can teach each course, with every course present", () => {
    expect(problem.qualified.size).toBe(9);
    expect(problem.qualified.get("ENG 101")).toEqual(new Set(["ADAMS", "BAKER"]));
    expect(problem.qualified.get("ENG 401")).toEqual(new Set(["EVANS", "FOX"]));
  });

  it("blocks only MWF 12:00, naming Common Hour (tiny.expected.json)", () => {
    expect([...problem.blockedBy.keys()]).toEqual(["MWF 12:00-12:50"]);
    expect(problem.blockedBy.get("MWF 12:00-12:50")?.name).toBe("Common Hour");
  });

  it("finds that tiny's slots overlap only themselves", () => {
    expect(problem.overlapping.size).toBe(6);
    for (const [id, overlaps] of problem.overlapping) expect(overlaps).toEqual(new Set([id]));
  });

  it("gives every section an empty list of conflict groups (tiny has none)", () => {
    expect(problem.conflictGroupsOf.size).toBe(9);
    for (const groups of problem.conflictGroupsOf.values()) expect(groups).toEqual([]);
  });
});

describe("buildProblem on cases tiny.json doesn't have", () => {
  const slot = (id: string, days: TimeSlot["days"], start: number, end: number): TimeSlot => ({
    id, group: "G", days, start, end, primeTime: true,
  });
  const blackout = (name: string, rule: Blackout["rule"]): Blackout => ({ name, days: ["M"], start: 540, end: 600, rule });

  const nine = slot("MWF 09:00-09:50", ["M", "W", "F"], 540, 590);
  const nineThirty = slot("MW 09:30-10:45", ["M", "W"], 570, 645); // overlaps nine on M and W
  const tuesday = slot("TR 09:00-10:15", ["T", "R"], 540, 615); // same hours, different days
  const input: ValidInput = {
    ...tinyInput(),
    timeSlots: [nine, nineThirty, tuesday],
    blackouts: [blackout("Avoid me", "Avoid"), blackout("First", "Never"), blackout("Second", "Never")],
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

  it("blocks only for Never blackouts, naming the first one a slot touches", () => {
    expect(problem.blockedBy.get(nine.id)?.name).toBe("First");
    expect(problem.blockedBy.get(nineThirty.id)?.name).toBe("First");
    expect(problem.blockedBy.has(tuesday.id)).toBe(false);
  });

  it("lists every conflict group a section is in", () => {
    expect(problem.conflictGroupsOf.get("ENG 101-01")?.map((g) => g.id)).toEqual(["Lecture+lab", "Cohort"]);
    expect(problem.conflictGroupsOf.get("ENG 110-01")?.map((g) => g.id)).toEqual(["Lecture+lab"]);
    expect(problem.conflictGroupsOf.get("ENG 202-01")).toEqual([]);
  });
});
