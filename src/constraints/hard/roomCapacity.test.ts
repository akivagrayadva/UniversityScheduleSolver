import { describe, expect, it } from "vitest";
import { changed, tinyReference } from "../../testing/problem.ts";
import { roomCapacity } from "./roomCapacity.ts";

const { problem, schedule: fiveSlots } = tinyReference("fiveSlots");

describe("roomCapacity", () => {
  it("is a unary hard constraint", () => {
    expect([roomCapacity.id, roomCapacity.kind, roomCapacity.scope]).toEqual(["roomCapacity", "hard", "unary"]);
  });

  it.each(["fiveSlots", "fourSlots"] as const)("finds nothing wrong with the %s reference schedule", (name) => {
    const reference = tinyReference(name);
    expect(roomCapacity.check(reference.schedule, reference.problem)).toEqual([]);
  });

  it("reports a section with more students than the room seats", () => {
    const broken = changed(fiveSlots, "ENG 101-01", { room: "Hall B" }); // 60 students, 40 seats
    expect(roomCapacity.check(broken, problem)).toEqual([
      {
        constraint: "roomCapacity",
        kind: "hard",
        sections: ["ENG 101-01"],
        cost: 1,
        message: "ENG 101-01 has 60 students, but Hall B seats 40",
      },
    ]);
  });

  it("accepts a room that seats exactly the enrollment", () => {
    const exact = changed(fiveSlots, "ENG 150-01", { room: "Lab C" }); // 30 students, 30 seats
    expect(roomCapacity.check(exact, problem)).toEqual([]);
  });

  it("has a localCost of 1 for a room too small, else 0", () => {
    expect(roomCapacity.localCost("ENG 101-01", { slot: "MWF 09:00-09:50", room: "Hall B", instructor: "BAKER" }, fiveSlots, problem)).toBe(1);
    expect(roomCapacity.localCost("ENG 101-01", { slot: "MWF 09:00-09:50", room: "Hall A", instructor: "BAKER" }, fiveSlots, problem)).toBe(0);
  });
});
