import { describe, expect, it } from "vitest";
import { changed, tinyProblem, tinyReference } from "../../testing/problem.ts";
import { roomFeatures } from "./roomFeatures.ts";

const { problem, schedule: fiveSlots } = tinyReference("fiveSlots");

describe("roomFeatures", () => {
  it("is a unary hard constraint", () => {
    expect([roomFeatures.id, roomFeatures.kind, roomFeatures.scope]).toEqual(["roomFeatures", "hard", "unary"]);
  });

  it.each(["fiveSlots", "fourSlots"] as const)("finds nothing wrong with the %s reference schedule", (name) => {
    const reference = tinyReference(name);
    expect(roomFeatures.check(reference.schedule, reference.problem)).toEqual([]);
  });

  it("reports a section in a room missing a feature it needs", () => {
    const broken = changed(fiveSlots, "ENG 110-01", { room: "Hall A" }); // needs computers; Hall A has a projector only
    expect(roomFeatures.check(broken, problem)).toEqual([
      {
        constraint: "roomFeatures",
        kind: "hard",
        sections: ["ENG 110-01"],
        cost: 1,
        message: "ENG 110-01 needs computers, which Hall A doesn't have",
      },
    ]);
  });

  it("names every missing feature, and only the missing ones", () => {
    const needsTwo = tinyProblem((input) => ({
      ...input,
      sections: input.sections.map((s) => (s.id === "ENG 110-01" ? { ...s, requiredFeatures: ["computers", "chem lab"] } : s)),
    }));
    const messages = (room: string) =>
      roomFeatures.check(changed(fiveSlots, "ENG 110-01", { room }), needsTwo).map((v) => v.message);
    expect(messages("Lab C")).toEqual(["ENG 110-01 needs chem lab, which Lab C doesn't have"]);
    expect(messages("Hall A")).toEqual(["ENG 110-01 needs computers and chem lab, which Hall A doesn't have"]);
  });

  it("has a localCost of 1 for a room missing a feature, else 0", () => {
    expect(roomFeatures.localCost("ENG 110-01", { slot: "MWF 09:00-09:50", room: "Hall A", instructor: "ADAMS" }, fiveSlots, problem)).toBe(1);
    expect(roomFeatures.localCost("ENG 110-01", { slot: "MWF 09:00-09:50", room: "Lab C", instructor: "ADAMS" }, fiveSlots, problem)).toBe(0);
  });
});
