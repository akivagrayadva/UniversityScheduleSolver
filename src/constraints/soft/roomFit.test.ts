import { describe, expect, it } from "vitest";
import { tinyProblem, tinyReference } from "../../testing/problem.ts";
import { roomFit } from "./roomFit.ts";

// Rooms: Hall A 80 seats, Hall B 40, Lab C 30.
const { problem, schedule: fiveSlots } = tinyReference("fiveSlots");

describe("roomFit", () => {
  it("is a unary soft constraint", () => {
    expect([roomFit.id, roomFit.kind, roomFit.scope]).toEqual(["roomFit", "soft", "unary"]);
  });

  it("costs the fraction of seats left empty (worked by hand)", () => {
    const cost = (section: string, room: string, instructor: string) =>
      roomFit.localCost(section, { slot: "MWF 09:00-09:50", room, instructor }, fiveSlots, problem);
    expect(cost("ENG 401-01", "Hall A", "EVANS")).toBe(65 / 80); // 15 students: 0.8125
    expect(cost("ENG 101-01", "Hall A", "BAKER")).toBe(20 / 80); // 60 students: 0.25
  });

  it("explains the empty seats in its message", () => {
    const violation = roomFit.check(fiveSlots, problem).find((v) => v.sections[0] === "ENG 401-01");
    expect(violation).toEqual({
      constraint: "roomFit",
      kind: "soft",
      sections: ["ENG 401-01"],
      cost: 0.8125,
      message: "ENG 401-01 has 15 students in Hall A (80 seats): 65 seats empty",
    });
  });

  it("costs nothing for an exact fit, or a room too small (roomCapacity's job)", () => {
    const full = tinyProblem((input) => ({
      ...input,
      sections: input.sections.map((s) => (s.id === "ENG 110-01" ? { ...s, enrollment: 30 } : s)),
    }));
    const inLabC = { slot: "MWF 09:00-09:50", room: "Lab C", instructor: "ADAMS" };
    expect(roomFit.localCost("ENG 110-01", inLabC, fiveSlots, full)).toBe(0); // 30 students, 30 seats
    expect(roomFit.localCost("ENG 101-01", inLabC, fiveSlots, problem)).toBe(0); // 60 students, 30 seats
  });
});
