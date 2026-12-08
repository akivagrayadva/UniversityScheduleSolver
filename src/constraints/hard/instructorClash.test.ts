import { describe, expect, it } from "vitest";
import { changed, tinyReference } from "../../testing/problem.ts";
import { instructorClash } from "./instructorClash.ts";

const { problem, schedule: fiveSlots } = tinyReference("fiveSlots");

describe("instructorClash", () => {
  it("is a binary hard constraint", () => {
    expect([instructorClash.id, instructorClash.kind, instructorClash.scope]).toEqual(["instructorClash", "hard", "binary"]);
  });

  it.each(["fiveSlots", "fourSlots"] as const)("finds nothing wrong with the %s reference schedule", (name) => {
    const reference = tinyReference(name);
    expect(instructorClash.check(reference.schedule, reference.problem)).toEqual([]);
  });

  it("reports one instructor teaching two sections at the same time", () => {
    const broken = changed(fiveSlots, "ENG 202-01", { slot: "MWF 11:00-11:50" }); // CHEN also has ENG 201-01 at 11:00
    expect(instructorClash.check(broken, problem)).toEqual([
      {
        constraint: "instructorClash",
        kind: "hard",
        sections: ["ENG 201-01", "ENG 202-01"],
        cost: 1,
        message: "CHEN teaches ENG 201-01 and ENG 202-01 at MWF 11:00-11:50",
      },
    ]);
  });

  it("allows one instructor at different times", () => {
    // CHEN teaches at 09:00 and 11:00 in fiveSlots.
    expect(instructorClash.check(fiveSlots, problem)).toEqual([]);
  });

  it("has a localCost counting the clashes the value would cause", () => {
    const chenAt = (slot: string) => ({ slot, room: "Hall B", instructor: "CHEN" });
    expect(instructorClash.localCost("ENG 202-01", chenAt("MWF 11:00-11:50"), fiveSlots, problem)).toBe(1);
    expect(instructorClash.localCost("ENG 202-01", chenAt("MWF 09:00-09:50"), fiveSlots, problem)).toBe(0);
  });
});
