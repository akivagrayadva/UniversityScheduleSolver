import { describe, expect, it } from "vitest";
import { formatNumber } from "./format.ts";

describe("formatNumber", () => {
  it.each([
    [0, "0"],
    [20, "20"],
    [1.5, "1.5"],
    [0.375, "0.38"],
    [2 / 3, "0.67"],
    [12.004, "12"],
    [-0.001, "0"],
  ])("shows %d as %s", (value, text) => {
    expect(formatNumber(value)).toBe(text);
  });
});
