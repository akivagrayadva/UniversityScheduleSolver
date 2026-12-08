import { describe, expect, it } from "vitest";
import { HARD_CONSTRAINTS } from "../constraints/hardConstraints.ts";
import type { Problem, Section, SectionId, Value } from "../model/types.ts";
import { ewuReference, tinyProblem } from "../testing/problem.ts";
import type { Constraint } from "../constraints/constraint.ts";
import { exampleMessage, prune } from "./prune.ts";

const UNARY = HARD_CONSTRAINTS.filter((constraint) => constraint.scope === "unary");

/** Does placing `section` at `value` break a unary rule? Asked the checker's way, with check(). */
function breaksAUnaryRule(section: SectionId, value: Value, problem: Problem): boolean {
  return UNARY.some((constraint) => constraint.check(new Map([[section, value]]), problem).length > 0);
}

/** samples/tiny.json with one section's cells changed. */
function withSection(id: SectionId, changes: Partial<Section>): Problem {
  return tinyProblem((input) => ({
    ...input,
    sections: input.sections.map((section) => (section.id === id ? { ...section, ...changes } : section)),
  }));
}

describe("prune", () => {
  const problem = tinyProblem();
  const { domains } = prune(problem);

  it("leaves each tiny section the values worked out by hand", () => {
    // Usable slots x rooms that fit x instructors who may teach it, e.g.
    // ENG 301-01: only Diaz, who can't do 9:00, so 4 slots x 3 rooms = 12.
    expect(Object.fromEntries([...domains].map(([section, values]) => [section, values.length]))).toEqual({
      "ENG 101-01": 10,
      "ENG 110-01": 5,
      "ENG 150-01": 15,
      "ENG 201-01": 20,
      "ENG 202-01": 30,
      "ENG 301-01": 12,
      "ENG 302-01": 27,
      "ENG 350-01": 27,
      "ENG 401-01": 15,
    });
  });

  it("lists values by slot, then room, then instructor, each in tab order", () => {
    const values = domains.get("ENG 301-01");
    expect(values?.[0]).toEqual({ slot: "MWF 10:00-10:50", room: "Hall A", instructor: "DIAZ" });
    expect(values?.[1]).toEqual({ slot: "MWF 10:00-10:50", room: "Hall B", instructor: "DIAZ" });
    expect(values?.at(-1)).toEqual({ slot: "MWF 15:00-15:50", room: "Lab C", instructor: "DIAZ" });
  });

  it("keeps exactly the values that break no unary rule (judged by check())", () => {
    const { timeSlots, rooms, instructors, sections } = problem.input;
    for (const section of sections) {
      const kept = new Set(domains.get(section.id)?.map((value) => JSON.stringify(value)));
      for (const slot of timeSlots) {
        for (const room of rooms) {
          for (const instructor of instructors) {
            const value = { slot: slot.id, room: room.id, instructor: instructor.id };
            expect(kept.has(JSON.stringify(value))).toBe(!breaksAUnaryRule(section.id, value, problem));
          }
        }
      }
    }
  });

  it("counts each removed value once, under the first rule it breaks (worked by hand)", () => {
    const { events } = prune(problem);
    const prunedBy = (section: SectionId) =>
      events.filter((e) => e.section === section).map((e) => [e.reason, e.count]);
    // 108 = 6 slots x 3 rooms x 6 instructors. Only Diaz may teach 301; she can't do 9:00.
    expect(prunedBy("ENG 301-01")).toEqual([["instructorQualified", 90], ["instructorAvailable", 3], ["blackoutNever", 3]]);
    // 60 students fit only Hall A; Adams or Baker may teach it.
    expect(prunedBy("ENG 101-01")).toEqual([["roomCapacity", 72], ["instructorQualified", 24], ["blackoutNever", 2]]);
  });

  it("records each count as a prune event, before any search (step 0)", () => {
    expect(prune(problem).events[0]).toEqual({
      step: 0,
      phase: "prune",
      event: "prune",
      section: "ENG 101-01",
      reason: "roomCapacity",
      count: 72,
    });
  });

  it.each([
    ["tiny", problem],
    ["ewu-fall-2025", ewuReference("fall-2025").problem],
    ["ewu-winter-2026", ewuReference("winter-2026").problem],
  ] as const)("accounts for every combination in %s: kept + counted = all", (_name, p) => {
    const { domains, events } = prune(p);
    const all = p.input.timeSlots.length * p.input.rooms.length * p.input.instructors.length;
    for (const section of p.input.sections) {
      const counts = events.filter((e) => e.section === section.id).map((e) => e.count ?? 0);
      expect(counts.every((count) => count > 0)).toBe(true);
      expect((domains.get(section.id)?.length ?? 0) + counts.reduce((sum, count) => sum + count, 0)).toBe(all);
    }
  });

  it("finds nothing unplaceable in tiny", () => {
    expect(prune(problem).unplaceable).toEqual([]);
  });

  it("reports a section no room can seat, with the rule's own message as the example", () => {
    const { domains, unplaceable } = prune(withSection("ENG 101-01", { enrollment: 100 }));
    expect(domains.get("ENG 101-01")).toEqual([]);
    expect(unplaceable).toEqual([
      {
        section: "ENG 101-01",
        reasons: [{ rule: "roomCapacity", count: 108, example: "ENG 101-01 has 100 students, but Hall A seats 80" }],
      },
    ]);
  });

  it("gives one reason per rule when only the combination is impossible", () => {
    // The only room with computers seats 30; the rooms that seat 35 have no computers.
    const { unplaceable } = prune(withSection("ENG 110-01", { enrollment: 35 }));
    expect(unplaceable).toEqual([
      {
        section: "ENG 110-01",
        reasons: [
          { rule: "roomCapacity", count: 36, example: "ENG 110-01 has 35 students, but Lab C seats 30" },
          { rule: "roomFeatures", count: 72, example: "ENG 110-01 needs computers, which Hall A doesn't have" },
        ],
      },
    ]);
  });

  it("fails loudly if a rule's localCost and check() disagree (a bug, never an input problem)", () => {
    const disagrees: Constraint = {
      id: "slotGroup",
      kind: "hard",
      scope: "unary",
      check: () => [], // finds nothing wrong...
      localCost: () => 1, // ...but says the value is broken
    };
    const value = { slot: "MWF 09:00-09:50", room: "Hall A", instructor: "ADAMS" };
    expect(() => exampleMessage(disagrees, "ENG 101-01", value, problem)).toThrow(
      "slotGroup: localCost and check() disagree about ENG 101-01",
    );
  });

  it.each(["fall-2025", "winter-2026"] as const)("finds nothing unplaceable in ewu-%s", (term) => {
    expect(prune(ewuReference(term).problem).unplaceable).toEqual([]);
  });

  it.each(["fall-2025", "winter-2026", "spring-2026"] as const)(
    "keeps the real department's own choice for every ewu-%s section",
    (term) => {
      const { problem: ewu, schedule } = ewuReference(term);
      const ewuDomains = prune(ewu).domains;
      for (const [section, value] of schedule) expect(ewuDomains.get(section)).toContainEqual(value);
    },
  );
});
