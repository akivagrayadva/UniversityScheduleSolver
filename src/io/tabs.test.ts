import { describe, expect, it } from "vitest";
import tiny from "../../samples/tiny.json";
import { emptyLog } from "../testing/validation.ts";
import { formatMessage, idsOnTab, readRows, readTabs, type MessageLog } from "./tabs.ts";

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


describe("idsOnTab", () => {
  it("collects every id written on the tab, including rows with other problems", () => {
    const rows = [{ id: "ENG 101", level: "Senior Plus" }, { id: " ENG 110 " }, { id: 101 }];
    expect(idsOnTab(rows)).toEqual(new Set(["ENG 101", "ENG 110", "101"]));
  });

  it("skips blank, missing and unreadable ids", () => {
    expect(idsOnTab([{ id: "" }, {}, { id: true }, { id: "A" }])).toEqual(new Set(["A"]));
  });

  it("reads another column when asked, e.g. TimeSlots groups", () => {
    expect(idsOnTab([{ group: "MWF50" }, { group: "MWF50" }, { group: "TR75" }], "group")).toEqual(
      new Set(["MWF50", "TR75"]),
    );
  });
});
