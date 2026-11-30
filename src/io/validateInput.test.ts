import { describe, expect, it } from "vitest";
import tiny from "../../samples/tiny.json";
import {
  formatMessage,
  readRows,
  readTabs,
  validateBlackouts,
  validateCourses,
  validateTimeSlots,
  type MessageLog,
  type Row,
} from "./validateInput.ts";

const emptyLog = (): MessageLog => ({ errors: [], notes: [] });

/** Runs one tab checker; returns its result and its messages as the admin would read them. */
const run = <T>(validate: (rows: Row[], log: MessageLog) => T, rows: Row[]) => {
  const log = emptyLog();
  const value = validate(rows, log);
  return { value, errors: log.errors.map(formatMessage), notes: log.notes.map(formatMessage) };
};

describe("formatMessage", () => {
  it("puts the tab and spreadsheet row in front", () => {
    expect(formatMessage({ tab: "Sections", row: 14, text: "instructor 'Dr. Smth' is not on the Instructors tab" }))
      .toBe("Sections row 14: instructor 'Dr. Smth' is not on the Instructors tab");
  });

  it("names just the tab for a whole-tab problem", () => {
    expect(formatMessage({ tab: "Courses", text: "tab is missing" })).toBe("Courses: tab is missing");
  });

  it("gives the text alone for a whole-file problem", () => {
    expect(formatMessage({ text: "something about the file" })).toBe("something about the file");
  });
});

describe("readTabs", () => {
  it("reads every tab of samples/tiny.json with no messages", () => {
    const log = emptyLog();
    const tabs = readTabs(tiny, log);
    expect(log).toEqual(emptyLog());
    expect(tabs?.Courses).toHaveLength(9);
    expect(tabs?.TakeTogether).toEqual([]);
  });

  it("refuses something that is not a set of tabs", () => {
    for (const raw of [null, undefined, 42, "Courses", [tiny]]) {
      const log = emptyLog();
      expect(readTabs(raw, log)).toBeNull();
      expect(log.errors).toEqual([
        { text: "The file can't be read as a workbook (expected tabs such as Courses and Sections)" },
      ]);
    }
  });

  it("reports a missing required tab", () => {
    const log = emptyLog();
    expect(readTabs({ ...tiny, Courses: undefined }, log)).toBeNull();
    expect(log.errors).toEqual([{ tab: "Courses", text: "tab is missing" }]);
  });

  it("gives empty lists for optional tabs that are left out", () => {
    const log = emptyLog();
    const tabs = readTabs({ ...tiny, Prerequisites: undefined, TakeTogether: undefined, Blackouts: undefined }, log);
    expect(log.errors).toEqual([]);
    expect([tabs?.Prerequisites, tabs?.TakeTogether, tabs?.Blackouts]).toEqual([[], [], []]);
  });

  it("reports a tab that is not a list of rows", () => {
    const log = emptyLog();
    expect(readTabs({ ...tiny, Rooms: "Hall A" }, log)).toBeNull();
    expect(log.errors).toEqual([{ tab: "Rooms", text: "can't be read (expected a list of rows)" }]);
  });

  it("reports a row that is not a set of cells, with its spreadsheet row", () => {
    const log = emptyLog();
    expect(readTabs({ ...tiny, Rooms: [tiny.Rooms[0], "Hall B"] }, log)).toBeNull();
    expect(log.errors).toEqual([{ tab: "Rooms", row: 3, text: "can't be read (expected a row of cells)" }]);
  });

  it("reports every structural problem at once", () => {
    const log = emptyLog();
    readTabs({ ...tiny, Courses: undefined, Rooms: 7 }, log);
    expect(log.errors.map(formatMessage)).toEqual([
      "Courses: tab is missing",
      "Rooms: can't be read (expected a list of rows)",
    ]);
  });

  it("notes a tab it does not use (often a misspelled name) but carries on", () => {
    const log = emptyLog();
    expect(readTabs({ ...tiny, Notes: [] }, log)).not.toBeNull();
    expect(log.notes).toEqual([{ tab: "Notes", text: "not a tab Course Correction uses; ignored" }]);
  });
});

describe("readRows", () => {
  const readId = (rows: Record<string, unknown>[], log: MessageLog) =>
    readRows("Courses", rows, log, (cells) => cells.text("id"));

  it("returns each row's value with its spreadsheet row number (the header is row 1)", () => {
    const log = emptyLog();
    expect(readId([{ id: "ENG 101" }, { id: "ENG 110" }], log)).toEqual([
      { row: 2, value: "ENG 101" },
      { row: 3, value: "ENG 110" },
    ]);
    expect(log.errors).toEqual([]);
  });

  it("turns cell problems into errors with tab and row, and drops only that row", () => {
    const log = emptyLog();
    expect(readId([{ id: "ENG 101" }, { id: "", title: "Lost" }, { id: "ENG 110" }], log)).toEqual([
      { row: 2, value: "ENG 101" },
      { row: 4, value: "ENG 110" },
    ]);
    expect(log.errors).toEqual([{ tab: "Courses", row: 3, text: "id is blank" }]);
  });

  it("drops a row when the read function adds a problem of its own", () => {
    const log = emptyLog();
    const result = readRows("TimeSlots", [{ start: "10:00", end: "09:00" }], log, (cells) => {
      cells.problems.push("start must be before end");
      return "anything";
    });
    expect(result).toEqual([]);
    expect(log.errors).toEqual([{ tab: "TimeSlots", row: 2, text: "start must be before end" }]);
  });

  it("skips completely blank rows silently (trailing spreadsheet rows)", () => {
    const log = emptyLog();
    const rows = [{ id: "ENG 101" }, { id: "", title: "  " }, {}, { id: null }, { id: "ENG 110" }];
    expect(readId(rows, log)).toEqual([
      { row: 2, value: "ENG 101" },
      { row: 6, value: "ENG 110" },
    ]);
    expect(log.errors).toEqual([]);
  });
});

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
