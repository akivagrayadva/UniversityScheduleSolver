import { describe, expect, it } from "vitest";
import type { TimeSlot } from "../../model/types.ts";
import { changed, tinyProblem, tinyReference } from "../../testing/problem.ts";
import { slotGroup } from "./slotGroup.ts";

/** tiny.json has only MWF50 slots; this TR75 slot gives a section somewhere wrong to go. */
const tr: TimeSlot = { id: "TR 09:00-10:15", group: "TR75", days: ["T", "R"], start: 540, end: 615, primeTime: true };
const problem = tinyProblem((input) => ({ ...input, timeSlots: [...input.timeSlots, tr] }));
const { schedule: fiveSlots } = tinyReference("fiveSlots");

describe("slotGroup", () => {
  it("is a unary hard constraint", () => {
    expect([slotGroup.id, slotGroup.kind, slotGroup.scope]).toEqual(["slotGroup", "hard", "unary"]);
  });

  it.each(["fiveSlots", "fourSlots"] as const)("finds nothing wrong with the %s reference schedule", (name) => {
    const reference = tinyReference(name);
    expect(slotGroup.check(reference.schedule, reference.problem)).toEqual([]);
  });

  it("reports a section placed in a slot outside its slot group", () => {
    const broken = changed(fiveSlots, "ENG 202-01", { slot: tr.id });
    expect(slotGroup.check(broken, problem)).toEqual([
      {
        constraint: "slotGroup",
        kind: "hard",
        sections: ["ENG 202-01"],
        cost: 1,
        message: "ENG 202-01 needs a slot in group MWF50, but TR 09:00-10:15 is in group TR75",
      },
    ]);
  });

  it("looks only at placed sections", () => {
    expect(slotGroup.check(new Map(), problem)).toEqual([]);
  });

  it("has a localCost of 1 for a slot outside the group, 0 inside, whatever else is placed", () => {
    const wrong = { slot: tr.id, room: "Hall B", instructor: "CHEN" };
    const right = { slot: "MWF 10:00-10:50", room: "Hall B", instructor: "CHEN" };
    expect(slotGroup.localCost("ENG 202-01", wrong, fiveSlots, problem)).toBe(1);
    expect(slotGroup.localCost("ENG 202-01", right, fiveSlots, problem)).toBe(0);
    expect(slotGroup.localCost("ENG 202-01", wrong, new Map(), problem)).toBe(1);
  });
});
