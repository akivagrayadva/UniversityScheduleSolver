import { describe, expect, it } from "vitest";
import type { CourseId, Problem } from "../../model/types.ts";
import { tinyProblem, tinyReference } from "../../testing/problem.ts";
import { roomRestriction } from "./roomRestriction.ts";

const { schedule: fiveSlots } = tinyReference("fiveSlots");

/** tiny.json with Lab C kept for some courses (tiny's rooms are all open). */
const labCKeptFor = (courses: CourseId[]): Problem =>
  tinyProblem((input) => ({
    ...input,
    rooms: input.rooms.map((r) => (r.id === "Lab C" ? { ...r, restrictedTo: courses } : r)),
  }));

describe("roomRestriction", () => {
  it("is a unary hard constraint", () => {
    expect([roomRestriction.id, roomRestriction.kind, roomRestriction.scope]).toEqual(["roomRestriction", "hard", "unary"]);
  });

  it.each(["fiveSlots", "fourSlots"] as const)("finds nothing wrong with the %s reference schedule", (name) => {
    const reference = tinyReference(name);
    expect(roomRestriction.check(reference.schedule, reference.problem)).toEqual([]);
  });

  it("reports a section in a room kept for other courses", () => {
    // fiveSlots puts ENG 110-01 and ENG 302-01 in Lab C.
    expect(roomRestriction.check(fiveSlots, labCKeptFor(["ENG 110"]))).toEqual([
      {
        constraint: "roomRestriction",
        kind: "hard",
        sections: ["ENG 302-01"],
        cost: 1,
        message: "Lab C is kept for ENG 110, so ENG 302-01 can't use it",
      },
    ]);
  });

  it("lets in every course the room lists", () => {
    expect(roomRestriction.check(fiveSlots, labCKeptFor(["ENG 110", "ENG 302"]))).toEqual([]);
  });

  it("lists all of the room's courses in the message", () => {
    const [violation] = roomRestriction.check(fiveSlots, labCKeptFor(["ENG 110", "ENG 401"]));
    expect(violation.message).toBe("Lab C is kept for ENG 110, ENG 401, so ENG 302-01 can't use it");
  });

  it("has a localCost of 1 for a room kept for other courses, else 0", () => {
    const problem = labCKeptFor(["ENG 110"]);
    expect(roomRestriction.localCost("ENG 302-01", { slot: "MWF 11:00-11:50", room: "Lab C", instructor: "FOX" }, fiveSlots, problem)).toBe(1);
    expect(roomRestriction.localCost("ENG 110-01", { slot: "MWF 09:00-09:50", room: "Lab C", instructor: "ADAMS" }, fiveSlots, problem)).toBe(0);
  });
});
