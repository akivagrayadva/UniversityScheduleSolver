import { describe, expect, it } from "vitest";
import { changed, tinyProblem, tinyReference } from "../../testing/problem.ts";
import { blackoutNever } from "./blackoutNever.ts";

const { problem, schedule: fiveSlots } = tinyReference("fiveSlots");

describe("blackoutNever", () => {
  it("is a unary hard constraint", () => {
    expect([blackoutNever.id, blackoutNever.kind, blackoutNever.scope]).toEqual(["blackoutNever", "hard", "unary"]);
  });

  it.each(["fiveSlots", "fourSlots"] as const)("finds nothing wrong with the %s reference schedule", (name) => {
    const reference = tinyReference(name);
    expect(blackoutNever.check(reference.schedule, reference.problem)).toEqual([]);
  });

  it("reports a section in a slot that meets during a Never blackout, naming the window", () => {
    const broken = changed(fiveSlots, "ENG 350-01", { slot: "MWF 12:00-12:50" }); // Common Hour is W 12:00-13:30
    expect(blackoutNever.check(broken, problem)).toEqual([
      {
        constraint: "blackoutNever",
        kind: "hard",
        sections: ["ENG 350-01"],
        cost: 1,
        message: "ENG 350-01 is at MWF 12:00-12:50, which meets during Common Hour (W 12:00-13:30)",
      },
    ]);
  });

  it("leaves Avoid blackouts to the soft constraint", () => {
    const avoidOnly = tinyProblem((input) => ({
      ...input,
      blackouts: input.blackouts.map((b) => ({ ...b, rule: "Avoid" as const })),
    }));
    expect(blackoutNever.check(changed(fiveSlots, "ENG 350-01", { slot: "MWF 12:00-12:50" }), avoidOnly)).toEqual([]);
  });

  it("has a localCost of 1 for a blocked slot, else 0", () => {
    const at = (slot: string) => ({ slot, room: "Hall A", instructor: "DIAZ" });
    expect(blackoutNever.localCost("ENG 350-01", at("MWF 12:00-12:50"), fiveSlots, problem)).toBe(1);
    expect(blackoutNever.localCost("ENG 350-01", at("MWF 14:00-14:50"), fiveSlots, problem)).toBe(0);
  });
});
