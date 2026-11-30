import { describe, expect, it } from "vitest";
import { changed, tinyProblem, tinyReference } from "../../testing/problem.ts";
import { instructorQualified } from "./instructorQualified.ts";

const { problem, schedule: fiveSlots } = tinyReference("fiveSlots");

describe("instructorQualified", () => {
  it("is a unary hard constraint", () => {
    expect([instructorQualified.id, instructorQualified.kind, instructorQualified.scope]).toEqual([
      "instructorQualified", "hard", "unary",
    ]);
  });

  it.each(["fiveSlots", "fourSlots"] as const)("finds nothing wrong with the %s reference schedule", (name) => {
    const reference = tinyReference(name);
    expect(instructorQualified.check(reference.schedule, reference.problem)).toEqual([]);
  });

  it("reports an instructor teaching a course they aren't qualified for", () => {
    const broken = changed(fiveSlots, "ENG 202-01", { instructor: "BAKER" }); // BAKER: 101, 150, 201
    expect(instructorQualified.check(broken, problem)).toEqual([
      {
        constraint: "instructorQualified",
        kind: "hard",
        sections: ["ENG 202-01"],
        cost: 1,
        message: "BAKER is teaching ENG 202-01, but isn't qualified for ENG 202",
      },
    ]);
  });

  it("holds a pinned section to its pin, even if someone else is qualified", () => {
    const broken = changed(fiveSlots, "ENG 401-01", { instructor: "FOX" }); // pinned to EVANS; FOX can teach ENG 401
    expect(instructorQualified.check(broken, problem).map((v) => v.message)).toEqual([
      "ENG 401-01 is pinned to EVANS, but FOX is teaching it",
    ]);
  });

  it("counts the pin as qualified, even if Qualifications doesn't list them", () => {
    const pinnedToAdams = tinyProblem((input) => ({
      ...input,
      sections: input.sections.map((s) => (s.id === "ENG 202-01" ? { ...s, instructor: "ADAMS" } : s)),
    }));
    const schedule = changed(fiveSlots, "ENG 202-01", { instructor: "ADAMS" }); // ADAMS: 101, 110 only
    expect(instructorQualified.check(schedule, pinnedToAdams)).toEqual([]);
  });

  it("has a localCost of 1 for an unqualified or wrong-pin instructor, else 0", () => {
    const at = (instructor: string) => ({ slot: "MWF 09:00-09:50", room: "Hall B", instructor });
    expect(instructorQualified.localCost("ENG 202-01", at("BAKER"), fiveSlots, problem)).toBe(1);
    expect(instructorQualified.localCost("ENG 202-01", at("FOX"), fiveSlots, problem)).toBe(0);
    expect(instructorQualified.localCost("ENG 401-01", at("FOX"), fiveSlots, problem)).toBe(1);
  });
});
