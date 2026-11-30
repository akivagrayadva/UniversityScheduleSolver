import { describe, expect, it } from "vitest";
import { isBlankRow, readCells } from "./cells.ts";

describe("isBlankRow", () => {
  it("is true when every cell is blank, missing or whitespace", () => {
    expect(isBlankRow({})).toBe(true);
    expect(isBlankRow({ id: "", title: "   ", level: null })).toBe(true);
  });

  it("is false when any cell has something in it, even a 0 or something unreadable", () => {
    expect(isBlankRow({ id: "", title: "x" })).toBe(false);
    expect(isBlankRow({ capacity: 0 })).toBe(false);
    expect(isBlankRow({ capacity: true })).toBe(false); // reported later as unreadable, not skipped
  });
});

describe("readCells", () => {
  describe("text (required)", () => {
    it("returns the trimmed text", () => {
      const cells = readCells({ id: "  ENG 101 " });
      expect(cells.text("id")).toBe("ENG 101");
      expect(cells.problems).toEqual([]);
    });

    it("reads a number as text (a course id like 101 may arrive as a number)", () => {
      expect(readCells({ id: 101 }).text("id")).toBe("101");
    });

    it("reports a blank, missing or whitespace-only cell", () => {
      for (const row of [{ id: "" }, { id: "   " }, {}, { id: null }]) {
        const cells = readCells(row);
        expect(cells.text("id")).toBeNull();
        expect(cells.problems).toEqual(["id is blank"]);
      }
    });

    it("reports a cell that is neither text nor a number, instead of crashing", () => {
      const cells = readCells({ id: true });
      expect(cells.text("id")).toBeNull();
      expect(cells.problems).toEqual(["id can't be read (expected text or a number)"]);
    });
  });

  describe("optionalText", () => {
    it("returns the trimmed text, or empty for a blank", () => {
      const cells = readCells({ title: " Composition I ", level: "" });
      expect(cells.optionalText("title")).toBe("Composition I");
      expect(cells.optionalText("level")).toBe("");
      expect(cells.optionalText("missing")).toBe("");
      expect(cells.problems).toEqual([]);
    });

    it("still reports an unreadable cell", () => {
      const cells = readCells({ title: {} });
      expect(cells.optionalText("title")).toBe("");
      expect(cells.problems).toEqual(["title can't be read (expected text or a number)"]);
    });
  });

  describe("wholeNumber", () => {
    it("reads a number or numeric text", () => {
      const cells = readCells({ a: 60, b: " 40 ", c: "0" });
      expect(cells.wholeNumber("a", 1)).toBe(60);
      expect(cells.wholeNumber("b", 1)).toBe(40);
      expect(cells.wholeNumber("c", 0)).toBe(0);
      expect(cells.problems).toEqual([]);
    });

    it("reports a blank", () => {
      const cells = readCells({ capacity: "" });
      expect(cells.wholeNumber("capacity", 1)).toBeNull();
      expect(cells.problems).toEqual(["capacity is blank"]);
    });

    it("reports text, fractions and negatives as not whole numbers", () => {
      for (const value of ["abc", "12.5", 12.5, "1e3", "-3", "3 seats"]) {
        const cells = readCells({ capacity: value });
        expect(cells.wholeNumber("capacity", 0), String(value)).toBeNull();
        expect(cells.problems).toEqual([`capacity '${value}' is not a whole number`]);
      }
    });

    it("reports a number below the minimum", () => {
      const cells = readCells({ capacity: 0 });
      expect(cells.wholeNumber("capacity", 1)).toBeNull();
      expect(cells.problems).toEqual(["capacity '0' must be at least 1"]);
    });
  });

  describe("list", () => {
    it("splits on commas, trims, and drops empty items", () => {
      const cells = readCells({ features: " lab,  projector ,, " });
      expect(cells.list("features")).toEqual(["lab", "projector"]);
    });

    it("gives an empty list for a blank or missing cell", () => {
      const cells = readCells({ features: "" });
      expect(cells.list("features")).toEqual([]);
      expect(cells.list("missing")).toEqual([]);
      expect(cells.problems).toEqual([]);
    });

    it("gives an empty list for an unreadable cell, and reports it", () => {
      const cells = readCells({ features: [] });
      expect(cells.list("features")).toEqual([]);
      expect(cells.problems).toEqual(["features can't be read (expected text or a number)"]);
    });

    it("reads a lone number as a one-item list", () => {
      expect(readCells({ restrictedTo: 101 }).list("restrictedTo")).toEqual(["101"]);
    });
  });

  describe("choice", () => {
    const priorities = ["Off", "Low", "Medium", "High"] as const;

    it("returns the official spelling, ignoring case and spaces", () => {
      const cells = readCells({ priority: " high " });
      expect(cells.choice("priority", priorities)).toBe("High");
      expect(cells.problems).toEqual([]);
    });

    it("reports a value that is not one of the options, listing them", () => {
      const cells = readCells({ priority: "Urgent" });
      expect(cells.choice("priority", priorities)).toBeNull();
      expect(cells.problems).toEqual(["priority 'Urgent' must be one of: Off, Low, Medium, High"]);
    });

    it("reports a blank", () => {
      const cells = readCells({});
      expect(cells.choice("priority", priorities)).toBeNull();
      expect(cells.problems).toEqual(["priority is blank"]);
    });
  });

  it("collects every problem in the row, in the order the cells were read", () => {
    const cells = readCells({ id: "", capacity: "lots" });
    cells.text("id");
    cells.wholeNumber("capacity", 1);
    expect(cells.problems).toEqual(["id is blank", "capacity 'lots' is not a whole number"]);
  });
});
