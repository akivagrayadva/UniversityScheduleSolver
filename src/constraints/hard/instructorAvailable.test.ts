import { describe, expect, it } from "vitest";
import type { TimeSlot } from "../../model/types.ts";
import { changed, tinyProblem, tinyReference } from "../../testing/problem.ts";
import { instructorAvailable } from "./instructorAvailable.ts";

const { problem, schedule: fiveSlots } = tinyReference("fiveSlots");

/** Overlaps DIAZ's unavailable MWF 09:00-09:50 on Monday and Wednesday, without being that slot. */
const mw930: TimeSlot = { id: "MW 09:30-10:45", group: "MWF50", days: ["M", "W"], start: 570, end: 645, primeTime: true };
const withMw930 = tinyProblem((input) => ({ ...input, timeSlots: [...input.timeSlots, mw930] }));

describe("instructorAvailable", () => {
  it("is a unary hard constraint", () => {
    expect([instructorAvailable.id, instructorAvailable.kind, instructorAvailable.scope]).toEqual([
      "instructorAvailable", "hard", "unary",
    ]);
  });

  it.each(["fiveSlots", "fourSlots"] as const)("finds nothing wrong with the %s reference schedule", (name) => {
    const reference = tinyReference(name);
    expect(instructorAvailable.check(reference.schedule, reference.problem)).toEqual([]);
  });

  it("reports an instructor placed in a slot they are unavailable for", () => {
    const broken = changed(fiveSlots, "ENG 301-01", { slot: "MWF 09:00-09:50" }); // DIAZ
    expect(instructorAvailable.check(broken, problem)).toEqual([
      {
        constraint: "instructorAvailable",
        kind: "hard",
        sections: ["ENG 301-01"],
        cost: 1,
        message: "DIAZ is unavailable at MWF 09:00-09:50",
      },
    ]);
  });

  it("judges by time: a different slot that overlaps an unavailable one counts", () => {
    const broken = changed(fiveSlots, "ENG 301-01", { slot: mw930.id });
    expect(instructorAvailable.check(broken, withMw930).map((v) => v.message)).toEqual([
      "DIAZ is unavailable at MWF 09:00-09:50, which overlaps MW 09:30-10:45",
    ]);
  });

  it("has a localCost of 1 for a slot the instructor can't make, else 0", () => {
    const diazAt = (slot: string) => ({ slot, room: "Hall B", instructor: "DIAZ" });
    expect(instructorAvailable.localCost("ENG 301-01", diazAt("MWF 09:00-09:50"), fiveSlots, problem)).toBe(1);
    expect(instructorAvailable.localCost("ENG 301-01", diazAt(mw930.id), fiveSlots, withMw930)).toBe(1);
    expect(instructorAvailable.localCost("ENG 301-01", diazAt("MWF 10:00-10:50"), fiveSlots, problem)).toBe(0);
  });
});
