import { describe, expect, it } from "vitest";
import tiny from "../../samples/tiny.json";
import { ids, run } from "../testing/validation.ts";
import { validateCourses, validateInstructors, validateTimeSlots } from "./validateCatalog.ts";
import type { Row } from "./tabs.ts";
import { DEFAULT_SETTINGS, validateConflictGroups, validateSections, validateSettings } from "./validateTerm.ts";

/** samples/tiny.json's catalog, validated: what the this-term tabs refer to. */
const courses = run(validateCourses, tiny.Courses).value;
const timeSlots = run(validateTimeSlots, tiny.TimeSlots).value;
const instructors = run((r, log) => validateInstructors(r, log, timeSlots), tiny.Instructors).value;
const slotGroups = new Set(timeSlots.map((slot) => slot.group));

describe("validateSections", () => {
  const section = (cells: Row = {}): Row => ({
    id: "ENG 101-01", course: "ENG 101", enrollment: 60, slotGroup: "MWF50", requiredFeatures: "", instructor: "", ...cells,
  });
  const runWith = (rows: Row[]) => run((r, log) => validateSections(r, log, ids(courses), slotGroups, ids(instructors)), rows);

  it("reads samples/tiny.json's sections", () => {
    const { value, errors } = runWith(tiny.Sections);
    expect(errors).toEqual([]);
    expect(value).toHaveLength(9);
    expect(value[0]).toEqual({ id: "ENG 101-01", course: "ENG 101", enrollment: 60, slotGroup: "MWF50", requiredFeatures: [] });
    expect(value[1].requiredFeatures).toEqual(["computers"]); // ENG 110-01
    expect(value[8].instructor).toBe("EVANS"); // ENG 401-01 is pinned
  });

  it("leaves the instructor out when no one is pinned", () => {
    expect("instructor" in runWith([section()]).value[0]).toBe(false);
  });

  it("lowercases required features and allows an enrollment of 0", () => {
    const { value, errors } = runWith([section({ requiredFeatures: "Projector, Chem Lab", enrollment: 0 })]);
    expect(errors).toEqual([]);
    expect(value[0].requiredFeatures).toEqual(["projector", "chem lab"]);
    expect(value[0].enrollment).toBe(0);
  });

  it("reports a course, slot group or pinned instructor that doesn't exist", () => {
    const { value, errors } = runWith([
      section({ course: "ENG 999" }),
      section({ id: "B", slotGroup: "TR75" }),
      section({ id: "C", instructor: "Dr. Smth" }),
    ]);
    expect(value).toEqual([]);
    expect(errors).toEqual([
      "Sections row 2: course 'ENG 999' is not on the Courses tab",
      "Sections row 3: slotGroup 'TR75' matches no group on the TimeSlots tab, so this section could never be placed",
      "Sections row 4: instructor 'Dr. Smth' is not on the Instructors tab",
    ]);
  });

  it("reports a bad enrollment, a blank cell, and a repeated id", () => {
    const { value, errors } = runWith([
      section(),
      section({ id: "B", enrollment: "-5" }),
      section({ id: "C", slotGroup: "" }),
      section({ id: "", course: "ENG 110" }),
      section({ course: "ENG 110" }),
    ]);
    expect(value.map((s) => s.id)).toEqual(["ENG 101-01"]);
    expect(errors).toEqual([
      "Sections row 3: enrollment '-5' is not a whole number",
      "Sections row 4: slotGroup is blank",
      "Sections row 5: id is blank",
      "Sections row 6: id 'ENG 101-01' is already used on row 2",
    ]);
  });
});

describe("validateConflictGroups", () => {
  const sections = run(
    (r, log) => validateSections(r, log, ids(courses), slotGroups, ids(instructors)),
    tiny.Sections,
  ).value;
  const row = (group: string, section: string): Row => ({ group, section });
  const runWith = (rows: Row[]) => run((r, log) => validateConflictGroups(r, log, ids(sections)), rows);

  it("gives no groups for samples/tiny.json's empty tab", () => {
    expect(runWith(tiny.ConflictGroups)).toEqual({ value: [], errors: [], notes: [] });
  });

  it("gathers rows into groups of sections, merging repeats", () => {
    const { value, errors } = runWith([
      row("Cohort", "ENG 101-01"),
      row("Cohort", "ENG 110-01"),
      row("Cohort", "ENG 101-01"),
    ]);
    expect(errors).toEqual([]);
    expect(value).toEqual([{ id: "Cohort", sections: ["ENG 101-01", "ENG 110-01"] }]);
  });

  it("reports an unknown section and a one-section group, without a cascade", () => {
    const { value, errors } = runWith([
      row("Solo", "ENG 101-01"),
      row("Lab", "ENG 110-01"),
      row("Lab", "ENG 110-99"),
    ]);
    expect(value).toEqual([]);
    expect(errors).toEqual([
      "ConflictGroups row 4: section 'ENG 110-99' is not on the Sections tab",
      "ConflictGroups row 2: group 'Solo' has only one section (ENG 101-01); a group needs at least two",
    ]);
  });
});

describe("validateSettings", () => {
  const row = (constraint: string, priority: string): Row => ({ constraint, priority });

  it("reads samples/tiny.json's settings: take-together High, everything else Off", () => {
    const { value, errors, notes } = run(validateSettings, tiny.Settings);
    expect(errors).toEqual([]);
    expect(notes).toEqual([]);
    expect(value).toEqual({
      primeTime: "Off",
      blackoutAvoid: "Off",
      instructorPreference: "Off",
      roomFit: "Off",
      sectionSpread: "Off",
      takeTogetherOverlap: "High",
    });
  });

  it("has PLAN.md's defaults: High for take-together overlap and blackout-avoid, Medium for the rest", () => {
    expect(DEFAULT_SETTINGS).toEqual({
      primeTime: "Medium",
      blackoutAvoid: "High",
      instructorPreference: "Medium",
      roomFit: "Medium",
      sectionSpread: "Medium",
      takeTogetherOverlap: "High",
    });
  });

  it("fills in every constraint left out with its default, and notes each one", () => {
    const { value, errors, notes } = run(validateSettings, [row("roomFit", "Low")]);
    expect(errors).toEqual([]);
    expect(value).toEqual({ ...DEFAULT_SETTINGS, roomFit: "Low" });
    expect(notes).toEqual([
      "Settings: no row for primeTime; using Medium",
      "Settings: no row for blackoutAvoid; using High",
      "Settings: no row for instructorPreference; using Medium",
      "Settings: no row for sectionSpread; using Medium",
      "Settings: no row for takeTogetherOverlap; using High",
    ]);
  });

  it("gives all defaults (and six notes) for an empty tab", () => {
    const { value, notes } = run(validateSettings, []);
    expect(value).toEqual(DEFAULT_SETTINGS);
    expect(notes).toHaveLength(6);
  });

  it("accepts constraint and priority in any case", () => {
    const { value, errors } = run(validateSettings, [row("ROOMFIT", "high"), row("primetime", "OFF")]);
    expect(errors).toEqual([]);
    expect([value.roomFit, value.primeTime]).toEqual(["High", "Off"]);
  });

  it("reports an unknown constraint or priority, and a repeated constraint", () => {
    const { errors } = run(validateSettings, [
      row("roomSize", "High"),
      row("roomFit", "Urgent"),
      row("primeTime", "Low"),
      row("primeTime", "High"),
    ]);
    expect(errors).toEqual([
      "Settings row 2: constraint 'roomSize' must be one of: primeTime, blackoutAvoid, instructorPreference, roomFit, sectionSpread, takeTogetherOverlap",
      "Settings row 3: priority 'Urgent' must be one of: Off, Low, Medium, High",
      "Settings row 5: constraint 'primeTime' is already used on row 4",
    ]);
  });

  it("does not also note a default for a constraint whose row was reported", () => {
    const { notes } = run(validateSettings, [row("roomFit", "Urgent")]);
    expect(notes).not.toContain("Settings: no row for roomFit; using Medium");
    expect(notes).toHaveLength(5);
  });
});
