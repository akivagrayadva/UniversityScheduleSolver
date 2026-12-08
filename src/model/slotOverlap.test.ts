import { describe, expect, it } from "vitest";
import { weeklyTimesOverlap } from "./slotOverlap.ts";
import type { Blackout, Day, TimeSlot, WeeklyTime } from "./types.ts";

/** Clock time to minutes since midnight: hm(9, 50) -> 590. */
const hm = (hours: number, minutes: number): number => hours * 60 + minutes;

const time = (days: Day[], start: number, end: number): WeeklyTime => ({ days, start, end });

/** Overlap must not depend on argument order, so every case checks both. */
function expectOverlap(a: WeeklyTime, b: WeeklyTime, expected: boolean): void {
  expect(weeklyTimesOverlap(a, b)).toBe(expected);
  expect(weeklyTimesOverlap(b, a)).toBe(expected);
}

describe("weeklyTimesOverlap", () => {
  const mwf0900 = time(["M", "W", "F"], hm(9, 0), hm(9, 50));

  it("overlaps an identical time", () => {
    expectOverlap(mwf0900, mwf0900, true);
  });

  it("overlaps when times partly overlap on a shared day", () => {
    expectOverlap(mwf0900, time(["M", "W", "F"], hm(9, 30), hm(10, 20)), true);
  });

  it("overlaps when one time sits inside the other", () => {
    expectOverlap(mwf0900, time(["M"], hm(8, 0), hm(12, 0)), true);
  });

  it("does not overlap back-to-back times (end is exclusive)", () => {
    expectOverlap(mwf0900, time(["M", "W", "F"], hm(9, 50), hm(10, 40)), false);
  });

  it("does not overlap with a gap between the times", () => {
    expectOverlap(mwf0900, time(["M", "W", "F"], hm(10, 0), hm(10, 50)), false);
  });

  it("does not overlap at the same time on different days", () => {
    expectOverlap(mwf0900, time(["T", "R"], hm(9, 0), hm(10, 15)), false);
  });

  it("overlaps when only one day is shared", () => {
    expectOverlap(mwf0900, time(["W", "S"], hm(9, 0), hm(9, 50)), true);
  });

  it("does not overlap when either time has no days", () => {
    expectOverlap(mwf0900, time([], hm(9, 0), hm(9, 50)), false);
  });

  describe("slot vs. blackout (samples/tiny Common Hour)", () => {
    const commonHour: Blackout = {
      name: "Common Hour",
      days: ["W"],
      start: hm(12, 0),
      end: hm(13, 30),
      rule: "Never",
    };
    const slot = (start: number, end: number): TimeSlot => ({
      id: "unused here",
      group: "MWF50",
      primeTime: true,
      ...time(["M", "W", "F"], start, end),
    });

    it("blocks MWF 12:00, which meets on Wednesday during it", () => {
      expectOverlap(slot(hm(12, 0), hm(12, 50)), commonHour, true);
    });

    it("leaves MWF 11:00 and MWF 14:00 alone", () => {
      expectOverlap(slot(hm(11, 0), hm(11, 50)), commonHour, false);
      expectOverlap(slot(hm(14, 0), hm(14, 50)), commonHour, false);
    });
  });
});
