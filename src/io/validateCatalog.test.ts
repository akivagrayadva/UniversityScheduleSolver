import { describe, expect, it } from "vitest";
import tiny from "../../samples/tiny.json";
import { course } from "../testing/catalog.ts";
import { ids, run } from "../testing/validation.ts";
import {
  validateBlackouts,
  validateCourses,
  validateInstructors,
  validatePrerequisites,
  validateQualifications,
  validateRooms,
  validateTakeTogether,
  validateTimeSlots,
} from "./validateCatalog.ts";
import type { Row } from "./tabs.ts";
import type { TimeSlot } from "../model/types.ts";

describe("validateTimeSlots", () => {
  /** A good TimeSlots row, with any cells replaced. */
  const slot = (cells: Row = {}): Row => ({
    group: "MWF50", days: "MWF", start: "09:00", end: "09:50", primeTime: "Y", ...cells,
  });

  it("reads samples/tiny.json's slots, building each id from its time", () => {
    const { value, errors } = run(validateTimeSlots, tiny.TimeSlots);
    expect(errors).toEqual([]);
    expect(value).toHaveLength(6);
    expect(value[0]).toEqual({
      id: "MWF 09:00-09:50", group: "MWF50", days: ["M", "W", "F"], start: 540, end: 590, primeTime: true,
    });
    expect(value[5].primeTime).toBe(false); // MWF 15:00 is "N"
  });

  it("tidies days and times before building the id", () => {
    const { value } = run(validateTimeSlots, [slot({ days: "rt", start: "9:30", end: "10:45", primeTime: "n" })]);
    expect(value[0].id).toBe("TR 09:30-10:45");
    expect(value[0].primeTime).toBe(false);
  });

  it("explains bad days, times and prime-time cells", () => {
    const { value, errors } = run(validateTimeSlots, [
      slot({ days: "MTH" }),
      slot({ start: "9am" }),
      slot({ end: "" }),
      slot({ primeTime: "maybe" }),
    ]);
    expect(value).toEqual([]);
    expect(errors).toEqual([
      "TimeSlots row 2: days 'MTH' must use the day letters M T W R F S U (R is Thursday)",
      "TimeSlots row 3: start '9am' must be a 24-hour time like 09:00 or 13:30",
      "TimeSlots row 4: end is blank",
      "TimeSlots row 5: primeTime 'maybe' must be one of: Y, N",
    ]);
  });

  it("requires the end to be after the start", () => {
    const { errors } = run(validateTimeSlots, [slot({ start: "10:00", end: "09:00" }), slot({ end: "09:00" })]);
    expect(errors).toEqual([
      "TimeSlots row 2: end '09:00' must be after start '10:00'",
      "TimeSlots row 3: end '09:00' must be after start '09:00'",
    ]);
  });

  it("reports every problem in a row, not just the first", () => {
    const { errors } = run(validateTimeSlots, [slot({ group: "", days: "XYZ" })]);
    expect(errors).toEqual([
      "TimeSlots row 2: group is blank",
      "TimeSlots row 2: days 'XYZ' must use the day letters M T W R F S U (R is Thursday)",
    ]);
  });

  it("reports a repeated time, even in another group or spelled differently", () => {
    const { value, errors } = run(validateTimeSlots, [
      slot(),
      slot({ start: "10:00", end: "10:50" }),
      slot({ group: "OTHER", days: "wmf", start: "9:00" }),
    ]);
    expect(value.map((s) => s.id)).toEqual(["MWF 09:00-09:50", "MWF 10:00-10:50"]);
    expect(errors).toEqual(["TimeSlots row 4: time MWF 09:00-09:50 is already used on row 2"]);
  });
});

describe("validateBlackouts", () => {
  const blackout = (cells: Row = {}): Row => ({
    name: "Common Hour", days: "W", start: "12:00", end: "13:30", rule: "Never", ...cells,
  });

  it("reads samples/tiny.json's Common Hour", () => {
    const { value, errors } = run(validateBlackouts, tiny.Blackouts);
    expect(errors).toEqual([]);
    expect(value).toEqual([{ name: "Common Hour", days: ["W"], start: 720, end: 810, rule: "Never" }]);
  });

  it("accepts the rule in any case", () => {
    expect(run(validateBlackouts, [blackout({ rule: "avoid" })]).value[0].rule).toBe("Avoid");
  });

  it("explains a bad rule, a blank name and bad times", () => {
    const { value, errors } = run(validateBlackouts, [
      blackout({ rule: "Sometimes" }),
      blackout({ name: " " }),
      blackout({ start: "14:00" }),
    ]);
    expect(value).toEqual([]);
    expect(errors).toEqual([
      "Blackouts row 2: rule 'Sometimes' must be one of: Never, Avoid",
      "Blackouts row 3: name is blank",
      "Blackouts row 4: end '13:30' must be after start '14:00'",
    ]);
  });

  it("gives an empty list for an empty tab", () => {
    expect(run(validateBlackouts, [])).toEqual({ value: [], errors: [], notes: [] });
  });
});

describe("validateCourses", () => {
  it("reads samples/tiny.json's courses, with titles and no levels", () => {
    const { value, errors } = run(validateCourses, tiny.Courses);
    expect(errors).toEqual([]);
    expect(value).toHaveLength(9);
    expect(value[0]).toEqual({ id: "ENG 101", title: "Composition I", level: 0 });
  });

  it("leaves the title out when it is blank", () => {
    expect(run(validateCourses, [{ id: "ENG 101", title: "" }]).value).toEqual([{ id: "ENG 101", level: 0 }]);
  });

  it("reads a level as a name in any case, a number, or blank for 0", () => {
    const levels = ["Freshman", "sophomore", "JUNIOR", "Senior", "Graduate", "0", 3, "", undefined];
    const { value, errors } = run(validateCourses, levels.map((level, i) => ({ id: `C${i}`, level })));
    expect(errors).toEqual([]);
    expect(value.map((c) => c.level)).toEqual([1, 2, 3, 4, 5, 0, 3, 0, 0]);
  });

  it("explains a level it can't read", () => {
    const { value, errors } = run(validateCourses, [{ id: "ENG 101", level: "Senior Plus" }, { id: "ENG 102", level: 6 }]);
    expect(value).toEqual([]);
    expect(errors).toEqual([
      "Courses row 2: level 'Senior Plus' must be Freshman, Sophomore, Junior, Senior, Graduate, a number 0-5, or blank",
      "Courses row 3: level '6' must be Freshman, Sophomore, Junior, Senior, Graduate, a number 0-5, or blank",
    ]);
  });

  it("reports a blank or repeated id, keeping the first", () => {
    const { value, errors } = run(validateCourses, [
      { id: "ENG 101", title: "Composition I" },
      { id: "", title: "No id" },
      { id: "ENG 101", title: "Composition I again" },
    ]);
    expect(value).toEqual([{ id: "ENG 101", title: "Composition I", level: 0 }]);
    expect(errors).toEqual([
      "Courses row 3: id is blank",
      "Courses row 4: id 'ENG 101' is already used on row 2",
    ]);
  });
});

describe("validatePrerequisites", () => {
  const abc = ["A", "B", "C"].map((id) => course(id));
  const bchm = ["BCHM 101", "BCHM 102"].map((id) => course(id));
  const row = (c: string, requires: string, type: unknown = "prereq"): Row => ({ course: c, requires, type });
  const runWith = (courses: ReturnType<typeof course>[], rows: Row[]) =>
    run((r, log) => validatePrerequisites(r, log, ids(courses), courses), rows);

  it("reads samples/tiny.json's prerequisites against its courses", () => {
    const courses = run(validateCourses, tiny.Courses).value;
    const { value, errors } = runWith(courses, tiny.Prerequisites);
    expect(errors).toEqual([]);
    expect(value).toHaveLength(7);
    expect(value[0]).toEqual({ course: "ENG 150", requires: "ENG 101", type: "prereq" });
  });

  it("accepts the type in any case", () => {
    expect(runWith(abc, [row("B", "A", "COREQ")]).value).toEqual([{ course: "B", requires: "A", type: "coreq" }]);
  });

  it("reports courses that are blank or not on the Courses tab", () => {
    const { value, errors } = runWith(abc, [row("Z", "A"), row("B", "ENG 999"), row("", "A")]);
    expect(value).toEqual([]);
    expect(errors).toEqual([
      "Prerequisites row 2: course 'Z' is not on the Courses tab",
      "Prerequisites row 3: requires 'ENG 999' is not on the Courses tab",
      "Prerequisites row 4: course is blank",
    ]);
  });

  it("reports a blank or unknown type", () => {
    const { errors } = runWith(abc, [row("B", "A", ""), row("C", "A", "pre")]);
    expect(errors).toEqual([
      "Prerequisites row 2: type is blank",
      "Prerequisites row 3: type 'pre' must be one of: prereq, coreq",
    ]);
  });

  it("reports a course that requires itself", () => {
    expect(runWith(abc, [row("A", "A")]).errors).toEqual(["Prerequisites row 2: A can't require itself"]);
  });

  describe("loops", () => {
    it("reports a loop on its first row, naming every row in it", () => {
      const { errors } = runWith(abc, [row("B", "A"), row("C", "B"), row("A", "C")]);
      expect(errors).toEqual([
        "Prerequisites row 2: A -> B -> C -> A is a loop (rows 2, 3 and 4); one of these rows is wrong",
      ]);
    });

    it("lists the rows in sheet order, whatever order the loop runs in", () => {
      const { errors } = runWith(abc, [row("C", "B"), row("B", "A"), row("A", "C"), row("C", "A")]);
      expect(errors).toEqual([
        "Prerequisites row 2: A -> B -> C -> A is a loop (rows 2, 3 and 4); one of these rows is wrong",
      ]);
    });

    it("leaves rows outside the loop out of the message", () => {
      const courses = ["X", "A", "B"].map((id) => course(id));
      const { errors } = runWith(courses, [row("A", "X"), row("B", "A"), row("A", "B")]);
      expect(errors).toEqual([
        "Prerequisites row 3: A -> B -> A is a loop (rows 3 and 4); one of these rows is wrong",
      ]);
    });

    it("uses PLAN's wording when a corequisite also requires its partner", () => {
      const { errors } = runWith(bchm, [row("BCHM 101", "BCHM 102", "coreq"), row("BCHM 102", "BCHM 101")]);
      expect(errors).toEqual([
        "Prerequisites row 2: BCHM 101 is a corequisite of BCHM 102, but BCHM 102 also requires it (rows 2 and 3); one of these rows is wrong",
      ]);
    });

    it("still finds a loop among the good rows when other rows are bad", () => {
      const { errors } = runWith(abc, [row("B", "A"), row("Z", "A"), row("A", "B")]);
      expect(errors).toEqual([
        "Prerequisites row 3: course 'Z' is not on the Courses tab",
        "Prerequisites row 2: A -> B -> A is a loop (rows 2 and 4); one of these rows is wrong",
      ]);
    });

    it("stays quiet about a course whose Courses row was dropped, and still checks for loops", () => {
      // Z is written on the Courses tab, but its row was dropped (say, a bad
      // level), so Z is in the id set but not in the validated courses.
      const courseIds = new Set(["A", "B", "C", "Z"]);
      const { value, errors } = run(
        (r, log) => validatePrerequisites(r, log, courseIds, abc),
        [row("Z", "A"), row("B", "A"), row("A", "B")],
      );
      expect(value).toHaveLength(3); // no message about Z: its own row already has one
      expect(errors).toEqual([
        "Prerequisites row 3: A -> B -> A is a loop (rows 3 and 4); one of these rows is wrong",
      ]);
    });
  });
});

describe("validateTakeTogether", () => {
  const courses = ["A", "B", "C"].map((id) => course(id));
  const row = (group: string, c: string): Row => ({ group, course: c });
  const runWith = (rows: Row[]) => run((r, log) => validateTakeTogether(r, log, ids(courses)), rows);

  it("gives no groups for samples/tiny.json's empty tab", () => {
    expect(runWith(tiny.TakeTogether)).toEqual({ value: [], errors: [], notes: [] });
  });

  it("gathers rows into groups, in the order each group and course first appears", () => {
    const { value, errors } = runWith([row("G1", "A"), row("G1", "B"), row("G2", "B"), row("G2", "C"), row("G1", "C")]);
    expect(errors).toEqual([]);
    expect(value).toEqual([
      { id: "G1", courses: ["A", "B", "C"] },
      { id: "G2", courses: ["B", "C"] },
    ]);
  });

  it("merges a course listed twice in one group without complaint", () => {
    const { value, errors } = runWith([row("G", "A"), row("G", "A"), row("G", "B")]);
    expect(errors).toEqual([]);
    expect(value).toEqual([{ id: "G", courses: ["A", "B"] }]);
  });

  it("reports a group with only one course, on that group's first row", () => {
    const { value, errors } = runWith([row("G1", "A"), row("G1", "B"), row("Solo", "C"), row("Twice", "A"), row("Twice", "A")]);
    expect(value).toEqual([{ id: "G1", courses: ["A", "B"] }]);
    expect(errors).toEqual([
      "TakeTogether row 4: group 'Solo' has only one course (C); a group needs at least two",
      "TakeTogether row 5: group 'Twice' has only one course (A); a group needs at least two",
    ]);
  });

  it("reports a blank or unknown cell, without also calling its group too small", () => {
    const { value, errors } = runWith([row("G", "A"), row("G", "ENG 999"), row("", "B")]);
    expect(value).toEqual([]);
    expect(errors).toEqual([
      "TakeTogether row 3: course 'ENG 999' is not on the Courses tab",
      "TakeTogether row 4: group is blank",
    ]);
  });
});

describe("validateRooms", () => {
  const courses = ["BCHM 101", "BCHM 102"].map((id) => course(id));
  const room = (cells: Row = {}): Row => ({ id: "Hall A", capacity: 80, features: "", restrictedTo: "", ...cells });
  const runWith = (rows: Row[]) => run((r, log) => validateRooms(r, log, ids(courses)), rows);

  it("reads samples/tiny.json's rooms", () => {
    const tinyCourses = run(validateCourses, tiny.Courses).value;
    const { value, errors } = run((r, log) => validateRooms(r, log, ids(tinyCourses)), tiny.Rooms);
    expect(errors).toEqual([]);
    expect(value).toHaveLength(3);
    expect(value[2]).toEqual({ id: "Lab C", capacity: 30, features: ["computers", "projector"], restrictedTo: [] });
  });

  it("lowercases features, which may include the room's type", () => {
    const { value } = runWith([room({ features: " Projector, Chem Lab " })]);
    expect(value[0].features).toEqual(["projector", "chem lab"]);
  });

  it("keeps restrictedTo courses that are on the Courses tab", () => {
    const { value, errors } = runWith([room({ restrictedTo: "BCHM 101, BCHM 102" })]);
    expect(errors).toEqual([]);
    expect(value[0].restrictedTo).toEqual(["BCHM 101", "BCHM 102"]);
  });

  it("names every restrictedTo course that is not on the Courses tab", () => {
    const { value, errors } = runWith([room({ restrictedTo: "BCHM 101, ENG 101, BIO 101" })]);
    expect(value).toEqual([]);
    expect(errors).toEqual([
      "Rooms row 2: restrictedTo 'ENG 101' is not on the Courses tab",
      "Rooms row 2: restrictedTo 'BIO 101' is not on the Courses tab",
    ]);
  });

  it("reports a bad capacity, a blank id, and a repeated id", () => {
    const { value, errors } = runWith([
      room(),
      room({ id: "Hall B", capacity: 0 }),
      room({ id: "Hall C", capacity: "big" }),
      room({ id: "" }),
      room({ capacity: 40 }),
    ]);
    expect(value.map((r) => r.id)).toEqual(["Hall A"]);
    expect(errors).toEqual([
      "Rooms row 3: capacity '0' must be at least 1",
      "Rooms row 4: capacity 'big' is not a whole number",
      "Rooms row 5: id is blank",
      "Rooms row 6: id 'Hall A' is already used on row 2",
    ]);
  });
});

describe("validateInstructors", () => {
  const tinySlots = run(validateTimeSlots, tiny.TimeSlots).value;
  /** A 75-minute MWF slot that also starts at 09:00, so "MWF 09:00" is ambiguous. */
  const long: TimeSlot = { id: "MWF 09:00-10:15", group: "MWF75", days: ["M", "W", "F"], start: 540, end: 615, primeTime: true };
  const instructor = (cells: Row = {}): Row => ({
    id: "ADAMS", name: "Dr. Adams", maxSections: 2, unavailableSlots: "", preferredSlots: "", ...cells,
  });
  const runWith = (rows: Row[], slots = tinySlots) => run((r, log) => validateInstructors(r, log, slots), rows);

  it("reads samples/tiny.json's instructors, resolving short-form slots", () => {
    const { value, errors } = runWith(tiny.Instructors);
    expect(errors).toEqual([]);
    expect(value).toHaveLength(6);
    expect(value[0]).toEqual({ id: "ADAMS", name: "Dr. Adams", maxSections: 2, unavailableSlots: [], preferredSlots: [] });
    expect(value[3].unavailableSlots).toEqual(["MWF 09:00-09:50"]); // DIAZ
    expect(value[5].preferredSlots).toEqual(["MWF 10:00-10:50", "MWF 11:00-11:50"]); // FOX
  });

  it("accepts the full form, any case or spacing, and merges a slot listed twice", () => {
    const { value, errors } = runWith([instructor({ preferredSlots: "MWF 09:00-09:50, mwf 9:00 ,wmf 10:00" })]);
    expect(errors).toEqual([]);
    expect(value[0].preferredSlots).toEqual(["MWF 09:00-09:50", "MWF 10:00-10:50"]);
  });

  it("explains a slot it can't read or can't find", () => {
    const { value, errors } = runWith([
      instructor({ unavailableSlots: "MWF 9" }),
      instructor({ id: "B", unavailableSlots: "MWF 08:00" }),
      instructor({ id: "C", preferredSlots: "MWF 09:00-09:45" }),
    ]);
    expect(value).toEqual([]);
    expect(errors).toEqual([
      "Instructors row 2: unavailableSlots 'MWF 9' must be a slot like MWF 09:00 or MWF 09:00-09:50",
      "Instructors row 3: unavailableSlots 'MWF 08:00' is not on the TimeSlots tab",
      "Instructors row 4: preferredSlots 'MWF 09:00-09:45' is not on the TimeSlots tab",
    ]);
  });

  it("asks for the full time when the short form matches more than one slot", () => {
    const slots = [...tinySlots, long];
    const { errors } = runWith([instructor({ unavailableSlots: "MWF 09:00" })], slots);
    expect(errors).toEqual([
      "Instructors row 2: unavailableSlots 'MWF 09:00' matches more than one slot (MWF 09:00-09:50, MWF 09:00-10:15); write the full time",
    ]);
    expect(runWith([instructor({ unavailableSlots: "MWF 09:00-10:15" })], slots).value[0].unavailableSlots).toEqual([
      "MWF 09:00-10:15",
    ]);
  });

  it("reports a slot that is both unavailable and preferred", () => {
    const { value, errors } = runWith([instructor({ unavailableSlots: "MWF 09:00", preferredSlots: "MWF 09:00-09:50, MWF 10:00" })]);
    expect(value).toEqual([]);
    expect(errors).toEqual([
      "Instructors row 2: slot MWF 09:00-09:50 is in both unavailableSlots and preferredSlots",
    ]);
  });

  it("allows maxSections of 0 (teaching nothing this term)", () => {
    expect(runWith([instructor({ maxSections: 0 })]).value[0].maxSections).toBe(0);
  });

  it("reports a bad maxSections, a blank name, and a repeated id", () => {
    const { value, errors } = runWith([
      instructor(),
      instructor({ id: "B", maxSections: "-1" }),
      instructor({ id: "C", name: "" }),
      instructor({ name: "Someone Else" }),
    ]);
    expect(value.map((i) => i.id)).toEqual(["ADAMS"]);
    expect(errors).toEqual([
      "Instructors row 3: maxSections '-1' is not a whole number",
      "Instructors row 4: name is blank",
      "Instructors row 5: id 'ADAMS' is already used on row 2",
    ]);
  });
});

describe("validateQualifications", () => {
  const courses = ["ENG 101", "ENG 110"].map((id) => course(id));
  const instructors = run((r, log) => validateInstructors(r, log, []), [
    { id: "ADAMS", name: "Dr. Adams", maxSections: 2 },
    { id: "BAKER", name: "Dr. Baker", maxSections: 2 },
  ]).value;
  const runWith = (rows: Row[]) => run((r, log) => validateQualifications(r, log, ids(instructors), ids(courses)), rows);

  it("reads samples/tiny.json's qualifications against its instructors and courses", () => {
    const tinyCourses = run(validateCourses, tiny.Courses).value;
    const tinySlots = run(validateTimeSlots, tiny.TimeSlots).value;
    const tinyInstructors = run((r, log) => validateInstructors(r, log, tinySlots), tiny.Instructors).value;
    const { value, errors } = run(
      (r, log) => validateQualifications(r, log, ids(tinyInstructors), ids(tinyCourses)),
      tiny.Qualifications,
    );
    expect(errors).toEqual([]);
    expect(value).toHaveLength(15);
    expect(value[0]).toEqual({ instructor: "ADAMS", course: "ENG 101" });
  });

  it("reports an instructor or course that is not on its tab", () => {
    const { value, errors } = runWith([
      { instructor: "Dr. Smth", course: "ENG 101" },
      { instructor: "ADAMS", course: "ENG 999" },
    ]);
    expect(value).toEqual([]);
    expect(errors).toEqual([
      "Qualifications row 2: instructor 'Dr. Smth' is not on the Instructors tab",
      "Qualifications row 3: course 'ENG 999' is not on the Courses tab",
    ]);
  });

  it("merges an exact repeated row without complaint", () => {
    const { value, errors } = runWith([
      { instructor: "ADAMS", course: "ENG 101" },
      { instructor: "BAKER", course: "ENG 101" },
      { instructor: "ADAMS", course: "ENG 101" },
    ]);
    expect(errors).toEqual([]);
    expect(value).toEqual([
      { instructor: "ADAMS", course: "ENG 101" },
      { instructor: "BAKER", course: "ENG 101" },
    ]);
  });
});
