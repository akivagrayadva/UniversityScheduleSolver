import { describe, expect, it } from "vitest";
import type { Schedule, Value } from "../model/types.ts";
import { changed, ewuReference, randomSchedule, richTinyProblem, tinyReference } from "../testing/problem.ts";
import { mustGet } from "../util/maps.ts";
import { diffSchedules, differs } from "./diffSchedules.ts";

const { problem, schedule: fiveSlots } = tinyReference("fiveSlots");
const { schedule: fourSlots } = tinyReference("fourSlots");

describe("differs", () => {
  const value: Value = { slot: "MWF 09:00-09:50", room: "Hall A", instructor: "BAKER" };
  it.each<[string, Value | undefined, Value | undefined, boolean]>([
    ["the same value", value, { ...value }, false],
    ["a room-only change", value, { ...value, room: "Hall B" }, false],
    ["a slot change", value, { ...value, slot: "MWF 10:00-10:50" }, true],
    ["an instructor change", value, { ...value, instructor: "CHEN" }, true],
    ["placed in one, unscheduled in the other", value, undefined, true],
    ["unscheduled in the other, placed in one", undefined, value, true],
    ["unscheduled in both", undefined, undefined, false],
  ])("%s", (_name, a, b, expected) => {
    expect(differs(a, b)).toBe(expected);
  });
});

describe("diffSchedules", () => {
  it("finds tiny's two reference schedules 3 sections apart (ENG 302 everything, ENG 350 instructor, ENG 401 slot and room)", () => {
    const diff = diffSchedules(fiveSlots, fourSlots, problem);
    expect(diff.changes.map((change) => change.section)).toEqual(["ENG 302-01", "ENG 350-01", "ENG 401-01"]);
    expect(diff.different).toBe(3);
    expect(diff.changes[1]).toEqual({
      section: "ENG 350-01",
      a: { slot: "MWF 14:00-14:50", room: "Hall A", instructor: "DIAZ" },
      b: mustGet(fourSlots, "ENG 350-01"),
    });
  });

  it("lists a room-only change but does not count it as different", () => {
    const diff = diffSchedules(fiveSlots, changed(fiveSlots, "ENG 101-01", { room: "Hall B" }), problem);
    expect(diff.changes.map((change) => change.section)).toEqual(["ENG 101-01"]);
    expect(diff.different).toBe(0);
  });

  it("counts a section placed in only one schedule, and ignores one unscheduled in both", () => {
    const without = (schedule: Schedule, section: string) => {
      const copy = new Map(schedule);
      copy.delete(section);
      return copy;
    };
    const diff = diffSchedules(fiveSlots, without(fiveSlots, "ENG 202-01"), problem);
    expect(diff.changes).toEqual([{ section: "ENG 202-01", a: mustGet(fiveSlots, "ENG 202-01"), b: undefined }]);
    expect(diff.different).toBe(1);

    const neither = without(fiveSlots, "ENG 202-01");
    expect(diffSchedules(neither, neither, problem)).toEqual({ changes: [], different: 0 });
  });

  it("finds nothing between a schedule and itself, and the same sections either way round", () => {
    const rich = richTinyProblem();
    for (let seed = 1; seed <= 20; seed++) {
      const a = randomSchedule(rich, seed);
      const b = randomSchedule(rich, seed + 100);
      expect(diffSchedules(a, a, rich)).toEqual({ changes: [], different: 0 });
      const forward = diffSchedules(a, b, rich);
      const backward = diffSchedules(b, a, rich);
      expect(backward.changes.map((change) => change.section)).toEqual(forward.changes.map((change) => change.section));
      expect(backward.different).toBe(forward.different);
    }
  });

  it("counts slot and instructor changes, not room changes, on a real timetable (fall 2025: 5 slots, 3 instructors, 7 rooms)", () => {
    const { problem: fall, schedule: published } = ewuReference("fall-2025");
    const sections = [...published.keys()];
    // The first id on the tab that is not `id`.
    const otherThan = (items: { id: string }[], id: string) => items.filter((item) => item.id !== id)[0].id;
    let edited = published;
    for (const section of sections.slice(0, 5)) {
      edited = changed(edited, section, { slot: otherThan(fall.input.timeSlots, mustGet(published, section).slot) });
    }
    for (const section of sections.slice(5, 8)) {
      edited = changed(edited, section, { instructor: otherThan(fall.input.instructors, mustGet(published, section).instructor) });
    }
    for (const section of sections.slice(8, 15)) {
      edited = changed(edited, section, { room: otherThan(fall.input.rooms, mustGet(published, section).room) });
    }
    const diff = diffSchedules(published, edited, fall);
    expect(diff.changes).toHaveLength(15);
    expect(diff.different).toBe(8);
  });
});
