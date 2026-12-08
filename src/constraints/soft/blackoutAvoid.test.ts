import { describe, expect, it } from "vitest";
import type { Blackout } from "../../model/types.ts";
import { tinyProblem, tinyReference } from "../../testing/problem.ts";
import { blackoutAvoid } from "./blackoutAvoid.ts";

const { schedule: fiveSlots } = tinyReference("fiveSlots");
const mwf = (name: string, start: number, end: number, rule: Blackout["rule"]): Blackout => ({
  name, days: ["M", "W", "F"], start, end, rule,
});
const withBlackouts = (...blackouts: Blackout[]) => tinyProblem((input) => ({ ...input, blackouts: [...input.blackouts, ...blackouts] }));

describe("blackoutAvoid", () => {
  it("is a unary soft constraint", () => {
    expect([blackoutAvoid.id, blackoutAvoid.kind, blackoutAvoid.scope]).toEqual(["blackoutAvoid", "soft", "unary"]);
  });

  it("finds nothing in tiny, whose only blackout is Never (blackoutNever's job)", () => {
    expect(blackoutAvoid.check(fiveSlots, tinyProblem())).toEqual([]);
  });

  it("reports each section touching an Avoid window, naming the window", () => {
    const problem = withBlackouts(mwf("Lunch", 660, 720, "Avoid")); // MWF 11:00-12:00
    const violations = blackoutAvoid.check(fiveSlots, problem);
    expect(violations.map((v) => v.sections[0])).toEqual(["ENG 201-01", "ENG 301-01", "ENG 302-01"]); // the 11:00 sections
    expect(violations[0]).toEqual({
      constraint: "blackoutAvoid",
      kind: "soft",
      sections: ["ENG 201-01"],
      cost: 1,
      message: "ENG 201-01 is at MWF 11:00-11:50, during Lunch (MWF 11:00-12:00), which is best avoided",
    });
  });

  it("gives one violation, naming the first window, for a section touching two", () => {
    const problem = withBlackouts(mwf("Lunch", 660, 720, "Avoid"), mwf("Late morning", 690, 750, "Avoid")); // 11:30-12:30
    const violations = blackoutAvoid.check(fiveSlots, problem).filter((v) => v.sections[0] === "ENG 201-01");
    expect(violations.map((v) => [v.cost, v.message.includes("Lunch")])).toEqual([[1, true]]);
  });

  it("ignores Never windows", () => {
    const problem = withBlackouts(mwf("Closed", 660, 720, "Never"));
    expect(blackoutAvoid.check(fiveSlots, problem)).toEqual([]);
  });
});
