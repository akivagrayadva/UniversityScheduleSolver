import { describe, expect, it } from "vitest";
import { formatClock, formatWeeklyTime, parseClock, parseDays, parseSlotRef } from "./weeklyTime.ts";

describe("parseClock", () => {
  it("reads 24-hour times as minutes since midnight", () => {
    expect(parseClock("09:00")).toBe(540);
    expect(parseClock("13:30")).toBe(810);
    expect(parseClock("00:00")).toBe(0);
    expect(parseClock("23:59")).toBe(1439);
  });

  it("accepts a one-digit hour and surrounding spaces", () => {
    expect(parseClock("9:00")).toBe(540);
    expect(parseClock("  9:05 ")).toBe(545);
  });

  it("rejects anything that is not H:MM or HH:MM", () => {
    for (const bad of ["", "9", "900", "9:0", "09:000", "9.00", "9:00 AM", "-1:00", "abc"]) {
      expect(parseClock(bad), bad).toBeNull();
    }
  });

  it("rejects hours past 23 and minutes past 59", () => {
    expect(parseClock("24:00")).toBeNull();
    expect(parseClock("12:60")).toBeNull();
  });
});

describe("formatClock", () => {
  it("writes minutes as zero-padded 24-hour time", () => {
    expect(formatClock(540)).toBe("09:00");
    expect(formatClock(810)).toBe("13:30");
    expect(formatClock(0)).toBe("00:00");
  });

  it("round-trips with parseClock", () => {
    for (const text of ["00:00", "08:05", "12:00", "23:59"]) {
      expect(formatClock(parseClock(text) ?? -1)).toBe(text);
    }
  });
});

describe("parseDays", () => {
  it("reads day letters in M T W R F S U order", () => {
    expect(parseDays("MWF")).toEqual(["M", "W", "F"]);
    expect(parseDays("TR")).toEqual(["T", "R"]);
    expect(parseDays("SU")).toEqual(["S", "U"]);
  });

  it("accepts any order and lower case, and puts them back in week order", () => {
    expect(parseDays("wmf")).toEqual(["M", "W", "F"]);
    expect(parseDays("RT")).toEqual(["T", "R"]);
    expect(parseDays(" F ")).toEqual(["F"]);
  });

  it("rejects blanks, unknown letters and repeats", () => {
    expect(parseDays("")).toBeNull();
    expect(parseDays("   ")).toBeNull();
    expect(parseDays("MXF")).toBeNull(); // X is not a day
    expect(parseDays("TH")).toBeNull(); // Thursday is R, not TH
    expect(parseDays("M W F")).toBeNull(); // letters only, no spaces between
    expect(parseDays("MWM")).toBeNull(); // repeated day
  });
});

describe("formatWeeklyTime", () => {
  it("writes days, then start-end: the slot id format", () => {
    expect(formatWeeklyTime({ days: ["M", "W", "F"], start: 540, end: 590 })).toBe("MWF 09:00-09:50");
  });

  it("writes a blackout window the same way", () => {
    expect(formatWeeklyTime({ days: ["W"], start: 720, end: 810 })).toBe("W 12:00-13:30");
  });

  it("writes days in week order even if they were stored out of order", () => {
    expect(formatWeeklyTime({ days: ["F", "M"], start: 540, end: 590 })).toBe("MF 09:00-09:50");
  });
});

describe("parseSlotRef", () => {
  it("reads the full form, with an end", () => {
    expect(parseSlotRef("MWF 09:00-09:50")).toEqual({ days: ["M", "W", "F"], start: 540, end: 590 });
  });

  it("reads the short form, with no end", () => {
    expect(parseSlotRef("MWF 09:00")).toEqual({ days: ["M", "W", "F"], start: 540 });
  });

  it("is forgiving about case, day order, one-digit hours and spacing", () => {
    expect(parseSlotRef("  rt   9:30-10:45 ")).toEqual({ days: ["T", "R"], start: 570, end: 645 });
  });

  it("round-trips the slot ids formatWeeklyTime writes", () => {
    const time = { days: ["T" as const, "R" as const], start: 810, end: 885 };
    expect(parseSlotRef(formatWeeklyTime(time))).toEqual(time);
  });

  it("rejects text that is not days then a time", () => {
    for (const bad of [
      "", "MWF", "09:00", "MWF 09:00 extra", "MXF 09:00", "MWF 9", "MWF 09:00-", "MWF 09:00-9", "MWF 09:00-09:50-10:00",
    ]) {
      expect(parseSlotRef(bad), bad).toBeNull();
    }
  });
});
