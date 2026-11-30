import { describe, expect, it } from "vitest";
import tiny from "../../samples/tiny.json";
import { formatMessage, type Row } from "./tabs.ts";
import { validateInput } from "./validateInput.ts";
import { DEFAULT_SETTINGS } from "./validateTerm.ts";

type TabName = keyof typeof tiny;

/** A copy of samples/tiny.json with some cells of one row replaced. */
function tinyWith(tab: TabName, index: number, cells: Row): Record<string, unknown> {
  const rows: Row[] = tiny[tab];
  return { ...tiny, [tab]: rows.map((row, i) => (i === index ? { ...row, ...cells } : row)) };
}

/** validateInput's messages as the admin would read them. */
const messages = (raw: unknown) => {
  const result = validateInput(raw);
  return { ...result, errors: result.errors.map(formatMessage), notes: result.notes.map(formatMessage) };
};

describe("validateInput", () => {
  it("accepts samples/tiny.json with no errors or notes", () => {
    const { errors, notes, input } = messages(tiny);
    expect(errors).toEqual([]);
    expect(notes).toEqual([]);
    expect(input).not.toBeNull();
  });

  it("returns every tab, validated", () => {
    const { input } = validateInput(tiny);
    expect(input && {
      courses: input.courses.length,
      prerequisites: input.prerequisites.length,
      takeTogether: input.takeTogether.length,
      qualifications: input.qualifications.length,
      instructors: input.instructors.length,
      rooms: input.rooms.length,
      timeSlots: input.timeSlots.length,
      blackouts: input.blackouts.length,
      sections: input.sections.length,
      conflictGroups: input.conflictGroups.length,
    }).toEqual({
      courses: 9, prerequisites: 7, takeTogether: 0, qualifications: 15, instructors: 6,
      rooms: 3, timeSlots: 6, blackouts: 1, sections: 9, conflictGroups: 0,
    });
    expect(input?.settings.takeTogetherOverlap).toBe("High");
    expect(input?.timeSlots[0].id).toBe("MWF 09:00-09:50");
  });

  it("stops at a structural problem, before checking any rows", () => {
    const { errors, input } = messages({ ...tiny, Courses: undefined, Rooms: [{ id: "" }] });
    expect(input).toBeNull();
    expect(errors).toEqual(["Courses: tab is missing"]); // the blank room id is not reached
  });

  it("returns notes alongside a valid input", () => {
    const { errors, notes, input } = messages({ ...tiny, Settings: [] });
    expect(errors).toEqual([]);
    expect(input?.settings).toEqual(DEFAULT_SETTINGS);
    expect(notes).toHaveLength(6);
  });

  it("gives no input when any tab has an error, and reports problems from every tab in one pass", () => {
    const raw = { ...tinyWith("Rooms", 0, { capacity: "big" }), Sections: tinyWith("Sections", 2, { enrollment: -1 }).Sections };
    const { errors, input } = messages(raw);
    expect(input).toBeNull();
    expect(errors).toEqual([
      "Rooms row 2: capacity 'big' is not a whole number",
      "Sections row 4: enrollment '-1' is not a whole number",
    ]);
  });

  describe("one typo, one message (no cascades across tabs)", () => {
    it("a dropped course is still 'on the Courses tab' for every tab that names it", () => {
      // ENG 201 is named on Prerequisites, Qualifications and Sections.
      const { errors } = messages(tinyWith("Courses", 3, { level: "Senior Plus" }));
      expect(errors).toEqual([
        "Courses row 5: level 'Senior Plus' must be Freshman, Sophomore, Junior, Senior, Graduate, a number 0-5, or blank",
      ]);
    });

    it("a dropped instructor is still 'on the Instructors tab' for qualifications and pins", () => {
      // EVANS is on Qualifications and pinned to ENG 401-01.
      const { errors } = messages(tinyWith("Instructors", 4, { maxSections: "two" }));
      expect(errors).toEqual(["Instructors row 6: maxSections 'two' is not a whole number"]);
    });

    it("a dropped time slot's group still counts for Sections", () => {
      // LATE is a group that only the broken TimeSlots row has, and ENG 101-01 uses it.
      const raw = {
        ...tinyWith("TimeSlots", 5, { group: "LATE", end: "14:00" }),
        Sections: tinyWith("Sections", 0, { slotGroup: "LATE" }).Sections,
      };
      const { errors } = messages(raw);
      expect(errors).toEqual(["TimeSlots row 7: end '14:00' must be after start '15:00'"]);
    });
  });
});
