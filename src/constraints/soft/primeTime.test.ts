import { describe, expect, it } from "vitest";
import { tinyReference } from "../../testing/problem.ts";
import { primeTime } from "./primeTime.ts";

const { problem, schedule: fiveSlots } = tinyReference("fiveSlots");

describe("primeTime", () => {
  it("is a unary soft constraint", () => {
    expect([primeTime.id, primeTime.kind, primeTime.scope]).toEqual(["primeTime", "soft", "unary"]);
  });

  it("reports each section in a slot that isn't prime time (only MWF 15:00 in tiny)", () => {
    expect(primeTime.check(fiveSlots, problem)).toEqual([
      {
        constraint: "primeTime",
        kind: "soft",
        sections: ["ENG 401-01"],
        cost: 1,
        message: "ENG 401-01 is at MWF 15:00-15:50, which isn't prime time",
      },
    ]);
  });

  it("costs 1 outside prime time and 0 inside it", () => {
    const at = (slot: string) => primeTime.localCost("ENG 401-01", { slot, room: "Hall A", instructor: "EVANS" }, fiveSlots, problem);
    expect([at("MWF 15:00-15:50"), at("MWF 14:00-14:50")]).toEqual([1, 0]);
  });
});
