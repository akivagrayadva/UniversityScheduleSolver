import { describe, expect, it } from "vitest";
import ewuCatalog from "../../samples/ewu-catalog.json";
import ewuFall2025 from "../../samples/ewu-fall-2025.json";
import tiny from "../../samples/tiny.json";
import tinyExpected from "../../samples/tiny.expected.json";
import { buildPrereqGraph } from "../model/prereqGraph.ts";
import { weeklyTimesOverlap } from "../model/slotOverlap.ts";
import { takeTogetherPairs } from "../model/takeTogetherPairs.ts";
import { formatMessage, type Row } from "./tabs.ts";
import { validateInput } from "./validateInput.ts";
import { DEFAULT_SETTINGS } from "./validateTerm.ts";

type TabName = keyof typeof tiny;

/** A copy of samples/tiny.json with some cells of one row replaced. */
function tinyWith(tab: TabName, index: number, cells: Row): Record<string, unknown> {
  const rows: Row[] = tiny[tab];
  return { ...tiny, [tab]: rows.map((row, i) => (i === index ? { ...row, ...cells } : row)) };
}

/** A copy of samples/tiny.json with one row added to the end of a tab. */
function tinyPlus(tab: TabName, row: Row): Record<string, unknown> {
  const rows: Row[] = tiny[tab];
  return { ...tiny, [tab]: [...rows, row] };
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

describe("samples/tiny.json end to end: validation feeds the model", () => {
  const { input } = validateInput(tiny);
  if (input === null) throw new Error("samples/tiny.json should validate");
  const graph = buildPrereqGraph(input.courses, input.prerequisites);

  it("reproduces the oracle's depths", () => {
    expect(Object.fromEntries(graph.depth)).toEqual(tinyExpected.depth);
  });

  it("reproduces all 36 course pairs, class and weight", () => {
    // toMatchObject: same length and order; each pair also has a reason, which the oracle leaves out.
    expect(takeTogetherPairs(input.courses, graph, input.takeTogether)).toMatchObject(tinyExpected.pairs);
  });

  it("finds the one slot the Never blackout blocks", () => {
    const blocked: Record<string, string> = {};
    for (const blackout of input.blackouts.filter((b) => b.rule === "Never")) {
      for (const slot of input.timeSlots.filter((s) => weeklyTimesOverlap(s, blackout))) blocked[slot.id] = blackout.name;
    }
    expect(blocked).toEqual(tinyExpected.blockedSlots);
  });
});

describe("samples/ewu-catalog.json: a real department's catalogue", () => {
  // The catalogue tabs only; the term tabs are left empty until a term is added.
  const { errors, input } = messages({ ...ewuCatalog, Sections: [], ConflictGroups: [], Settings: [] });

  it("validates with no errors", () => {
    expect(errors).toEqual([]);
  });

  it("gives the depths worked out by hand", () => {
    if (input === null) throw new Error("samples/ewu-catalog.json should validate");
    const { depth } = buildPrereqGraph(input.courses, input.prerequisites);
    const pick = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, depth.get(id)]));
    // Level floors: 1xx -> 0, 2xx -> 1, 3xx -> 2, 4xx -> 3. Every step below
    // the floor is pushed up by a prerequisite chain.
    expect(pick(["MATH 114", "CSCD 210", "CSCD 211", "CSCD 260", "CSCD 300", "CSCD 327", "CSCD 350", "CSCD 350L", "CSCD 488", "CSCD 490"])).toEqual({
      "MATH 114": 0, // not in the catalogue; added with no prerequisites
      "CSCD 210": 1, // CSCD 110 (0), MATH 114 (0); the 2xx floor
      "CSCD 211": 2, // CSCD 210 (1)
      "CSCD 260": 3, // CSCD 240 (2, via CSCD 210); a 2xx course above its floor
      "CSCD 300": 3, // CSCD 211 (2), MATH 142 (1)
      "CSCD 327": 3, // CSCD 211 (2), MATH 301 (2, via MATH 142)
      "CSCD 350": 4, // CSCD 300 (3)
      "CSCD 350L": 4, // coreq of CSCD 350: shares its node
      "CSCD 488": 5, // CSCD 350 (4), CSCD 327 (3)
      "CSCD 490": 6, // CSCD 488 (5): deeper than any level floor
    });
  });
});

describe("the real catalogue's own mistakes, put back (docs/examples/ewu-2025-26.md)", () => {
  it("reports all three at once, each on its own row", () => {
    // ewu-catalog.json fixed these; a copy of fall with them restored is what
    // an admin loading the department's documents as written would see.
    const raw = {
      ...ewuCatalog,
      ...ewuFall2025,
      // MATH 114: CSCD 210 requires it, but the catalogue never lists it.
      Courses: ewuCatalog.Courses.filter((course) => course.id !== "MATH 114"),
      // APE: an exam, written in the prerequisites column like a course.
      Prerequisites: [...ewuCatalog.Prerequisites, { course: "CSCD 320", requires: "APE", type: "prereq" }],
      // CSCD 439ga: offered in spring 2026, but newer than the catalogue.
      Sections: [
        ...ewuFall2025.Sections,
        { id: "CSCD 439ga-01", course: "CSCD 439ga", enrollment: 30, slotGroup: "MWF50", requiredFeatures: "spokane", instructor: "" },
      ],
    };
    expect(messages(raw).errors).toEqual([
      "Prerequisites row 4: requires 'MATH 114' is not on the Courses tab",
      "Prerequisites row 181: requires 'APE' is not on the Courses tab",
      "Sections row 48: course 'CSCD 439ga' is not on the Courses tab",
    ]);
  });
});

describe("broken copies of samples/tiny.json: the messages an admin would see", () => {
  it("a prerequisite loop names the courses and every row in it", () => {
    const { errors } = messages(tinyPlus("Prerequisites", { course: "ENG 101", requires: "ENG 401", type: "prereq" }));
    expect(errors).toEqual([
      "Prerequisites row 3: ENG 101 -> ENG 201 -> ENG 301 -> ENG 401 -> ENG 101 is a loop (rows 3, 5, 8 and 9); one of these rows is wrong",
    ]);
  });

  it("PLAN.md's example: a misspelled pinned instructor", () => {
    const { errors } = messages(tinyWith("Sections", 8, { instructor: "Dr. Smth" }));
    expect(errors).toEqual(["Sections row 10: instructor 'Dr. Smth' is not on the Instructors tab"]);
  });

  it("a course id typed with a letter O for a zero", () => {
    const { errors } = messages(tinyWith("Sections", 0, { course: "ENG 1O1" }));
    expect(errors).toEqual(["Sections row 2: course 'ENG 1O1' is not on the Courses tab"]);
  });

  it("a new slot makes an instructor's short-form slot ambiguous", () => {
    const longSlot = { group: "MWF75", days: "MWF", start: "09:00", end: "10:15", primeTime: "Y" };
    const { errors } = messages(tinyPlus("TimeSlots", longSlot));
    expect(errors).toEqual([
      "Instructors row 5: unavailableSlots 'MWF 09:00' matches more than one slot (MWF 09:00-09:50, MWF 09:00-10:15); write the full time",
    ]);
  });

  it("the same slot time entered twice, written differently", () => {
    const again = { group: "OTHER", days: "wmf", start: "9:00", end: "09:50", primeTime: "N" };
    const { errors } = messages(tinyPlus("TimeSlots", again));
    expect(errors).toEqual(["TimeSlots row 8: time MWF 09:00-09:50 is already used on row 2"]);
  });

  it("a misspelled tab name: the real tab is missing, and the stray one is noted", () => {
    const { Sections, ...rest } = tiny;
    const { errors, notes, input } = messages({ ...rest, Section: Sections });
    expect(input).toBeNull();
    expect(errors).toEqual(["Sections: tab is missing"]);
    expect(notes).toEqual(["Section: not a tab Course Correction uses; ignored"]);
  });
});
