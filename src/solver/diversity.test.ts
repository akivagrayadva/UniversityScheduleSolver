import { describe, expect, it } from "vitest";
import { diffSchedules } from "../compare/diffSchedules.ts";
import type { Problem, Schedule } from "../model/types.ts";
import { changed, ewuReference, randomSchedule, richTinyProblem, tinyReference } from "../testing/problem.ts";
import { mustGet } from "../util/maps.ts";
import { diversityPenalty, type DiversityPenalty } from "./diversity.ts";

const { schedule: fiveSlots } = tinyReference("fiveSlots");
const { schedule: fourSlots } = tinyReference("fourSlots");
const ENG_101 = "ENG 101-01";
const at101 = mustGet(fiveSlots, ENG_101); // MWF 09:00, Hall A, BAKER

/** The penalty over a whole schedule: summed over its placed sections. */
function total(penalty: DiversityPenalty, schedule: Schedule): number {
  let sum = 0;
  for (const [section, value] of schedule) sum += penalty(section, value);
  return sum;
}

describe("diversityPenalty", () => {
  it("costs nothing when there are no earlier options (option 1)", () => {
    expect(total(diversityPenalty([], 1), fiveSlots)).toBe(0);
  });

  it("charges the weight for a section with the same slot and instructor as in an earlier option, whatever the room", () => {
    const penalty = diversityPenalty([fiveSlots], 2.5);
    expect(penalty(ENG_101, at101)).toBe(2.5);
    expect(penalty(ENG_101, { ...at101, room: "Hall B" })).toBe(2.5);
  });

  it("charges nothing once the slot or the instructor changed", () => {
    const penalty = diversityPenalty([fiveSlots], 1);
    expect(penalty(ENG_101, { ...at101, slot: "MWF 10:00-10:50" })).toBe(0);
    expect(penalty(ENG_101, { ...at101, instructor: "CHEN" })).toBe(0);
  });

  it("charges a section once, however many earlier options it repeats", () => {
    expect(diversityPenalty([fiveSlots, fiveSlots, fourSlots], 1)(ENG_101, at101)).toBe(1);
  });

  it("looks at every earlier option, not only the first", () => {
    const elsewhere = changed(fiveSlots, ENG_101, { slot: "MWF 11:00-11:50" });
    expect(diversityPenalty([elsewhere, fiveSlots], 1)(ENG_101, at101)).toBe(1);
  });

  it("charges nothing for a section the earlier option left unscheduled", () => {
    const without = new Map(fiveSlots);
    without.delete(ENG_101);
    expect(diversityPenalty([without], 1)(ENG_101, at101)).toBe(0);
  });

  it("agrees with diffSchedules: total = weight x sections placed in both and not counted as different", () => {
    const rich: Problem = richTinyProblem();
    const sections = rich.input.sections.map((s) => s.id);
    for (let seed = 1; seed <= 20; seed++) {
      const earlier = randomSchedule(rich, seed);
      const option = randomSchedule(rich, seed + 100);
      const unscheduledInBoth = sections.filter((s) => !earlier.has(s) && !option.has(s)).length;
      const repeated = sections.length - diffSchedules(earlier, option, rich).different - unscheduledInBoth;
      expect(total(diversityPenalty([earlier], 3), option)).toBe(3 * repeated);
    }
  });

  it("charges every section of a real timetable repeated whole (EWU fall: 46 sections)", () => {
    const { schedule: published } = ewuReference("fall-2025");
    expect(total(diversityPenalty([published], 1), published)).toBe(46);
  });
});
