import { describe, expect, it } from "vitest";
import tiny from "../../samples/tiny.json";
import { run } from "../testing/validation.ts";
import { validateCourses, validateInstructors, validateTimeSlots } from "./validateCatalog.ts";
import type { Row } from "./tabs.ts";
import { validateConflictGroups, validateSections } from "./validateTerm.ts";

/** samples/tiny.json's catalog, validated: what the this-term tabs refer to. */
const courses = run(validateCourses, tiny.Courses).value;
const timeSlots = run(validateTimeSlots, tiny.TimeSlots).value;
const instructors = run((r, log) => validateInstructors(r, log, timeSlots), tiny.Instructors).value;

describe("validateSections", () => {
  const section = (cells: Row = {}): Row => ({
    id: "ENG 101-01", course: "ENG 101", enrollment: 60, slotGroup: "MWF50", requiredFeatures: "", instructor: "", ...cells,
  });
  const runWith = (rows: Row[]) => run((r, log) => validateSections(r, log, courses, timeSlots, instructors), rows);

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
    (r, log) => validateSections(r, log, courses, timeSlots, instructors),
    tiny.Sections,
  ).value;
  const row = (group: string, section: string): Row => ({ group, section });
  const runWith = (rows: Row[]) => run((r, log) => validateConflictGroups(r, log, sections), rows);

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
