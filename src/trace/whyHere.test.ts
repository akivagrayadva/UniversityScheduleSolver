import { describe, expect, it } from "vitest";
import { keptOption, tinyOptions } from "../testing/options.ts";
import { tinyProblem } from "../testing/problem.ts";
import { whyHere } from "./whyHere.ts";

describe("whyHere", () => {
  // ENG 101-01 has 60 students and is not pinned. tiny has 6 slots x 3 rooms
  // x 6 instructors = 108 combinations. Only Hall A (80) seats 60: 6 x 2 x 6
  // = 72 go for Hall B and Lab C. Of Hall A's 36, only ADAMS and BAKER are
  // qualified: 6 x 4 = 24 go. MWF 12:00 touches Common Hour (W 12:00-13:30,
  // Never) for both: 2 go. 108 - 72 - 24 - 2 = 10 left.
  it("explains a placed section: what pruning left, what was chosen, and what it costs", () => {
    const { problem, result } = tinyOptions();
    expect(whyHere("ENG 101-01", result.options[0], problem)).toEqual([
      "108 possible combinations of time, room and instructor; 10 passed the fixed rules " +
        "(72 room too small, 24 instructor not qualified or not the one named, 2 in a Never blackout).",
      "Chosen: MWF 09:00-09:50, Hall A, Dr. Baker (BAKER).",
      "Soft cost here: 0, weighted by the priorities.",
      "It breaks no rules that are switched on.",
    ]);
  });

  it("names every rule the section breaks, and its weighted cost there", () => {
    // Option 2 (fourSlots): ENG 150 and ENG 302 overlap at MWF 10:00, weight 1;
    // take-together is High (20), and the whole overlap is charged to each.
    const { problem, result } = tinyOptions();
    const lines = whyHere("ENG 302-01", result.options[1], problem);
    expect(lines[1]).toBe("Chosen: MWF 10:00-10:50, Hall B, Dr. Diaz (DIAZ).");
    expect(lines[2]).toBe("Soft cost here: 20, weighted by the priorities.");
    expect(lines.slice(3)).toEqual([
      expect.stringMatching(/^Breaks: .*ENG 150-01.*ENG 302-01|^Breaks: .*ENG 302-01.*ENG 150-01/),
    ]);
  });

  it("leaves out violations that are about other sections", () => {
    // Option 2's one violation is ENG 150-01 with ENG 302-01; ENG 101-01 is not in it.
    const { problem, result } = tinyOptions();
    expect(result.options[1].violations).toHaveLength(1);
    expect(whyHere("ENG 101-01", result.options[1], problem).at(-1)).toBe("It breaks no rules that are switched on.");
  });

  it("says a section was left out, and why, when it has no place", () => {
    const { problem, result } = tinyOptions();
    const lines = whyHere("ENG 401-01", result.options[2], problem);
    expect(lines.slice(1)).toEqual([
      "Not placed: none of those fit with the rest of the schedule.",
      "Breaks: ENG 401-01 has no time, room or instructor yet",
    ]);
  });

  it("says when nothing passed the fixed rules, and when pruning removed nothing", () => {
    // Every room is too small for 500 students. Each removed combination
    // counts once, under the first rule it breaks, so room size takes all 108.
    // Then, separately, a section any value suits once the only blackout and
    // all but one instructor and room are gone.
    const crowded = tinyProblem((input) => ({
      ...input,
      sections: input.sections.map((s) => (s.id === "ENG 110-01" ? { ...s, enrollment: 500 } : s)),
    }));
    const option = keptOption(new Map(), crowded, 1);
    expect(whyHere("ENG 110-01", option, crowded).slice(0, 2)).toEqual([
      "108 possible combinations of time, room and instructor; 0 passed the fixed rules (108 room too small).",
      "Not placed: no combination passed the fixed rules.",
    ]);

    const open = tinyProblem((input) => ({
      ...input,
      blackouts: [],
      rooms: input.rooms.filter((room) => room.id === "Hall A"),
      instructors: input.instructors.filter((instructor) => instructor.id === "BAKER"),
      qualifications: input.qualifications.filter((q) => q.instructor === "BAKER"),
      sections: input.sections.filter((s) => s.id === "ENG 150-01"),
    }));
    const placed = new Map([["ENG 150-01", { slot: "MWF 10:00-10:50", room: "Hall A", instructor: "BAKER" }]]);
    expect(whyHere("ENG 150-01", keptOption(placed, open, 1), open)[0]).toBe(
      "6 possible combinations of time, room and instructor; all passed the fixed rules.",
    );
  });
});
