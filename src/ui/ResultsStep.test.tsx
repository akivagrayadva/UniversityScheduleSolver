// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import type { Schedule } from "../model/types.ts";
import { tinyOptions } from "../testing/options.ts";
import { tinyReference } from "../testing/problem.ts";
import { ResultsStep } from "./ResultsStep.tsx";

afterEach(cleanup);

/** Shows tiny's three hand-made options (testing/options.ts), and a published timetable if given. */
function renderResults(shortfall: string | null = null, published?: Schedule) {
  const { problem, result } = tinyOptions();
  const user = userEvent.setup();
  render(<ResultsStep problem={problem} result={{ ...result, shortfall }} published={published} />);
  return user;
}

/** The text of each cell in the summary row whose button is "Show option k" (or "Show published"). */
function summaryRow(k: number | "published") {
  const name = k === "published" ? "Show published" : `Show option ${k}`;
  const row = screen.getByRole("button", { name }).closest("tr");
  if (row === null) throw new Error(`${name} is not in a table row`);
  return Array.from(row.cells).map((cell) => cell.textContent);
}

/** tiny's fourSlots, standing in for a department's published timetable. */
const fourSlots = () => tinyReference("fourSlots").schedule;
const off = ["off", "off", "off", "off", "off"];

/** The section buttons in the timetable cell for a start time and day (0 = Monday). */
const gridCell = (start: string, day: number) =>
  within(within(screen.getByRole("row", { name: new RegExp(`^${start}`) })).getAllByRole("cell")[day])
    .queryAllByRole("button")
    .map((button) => button.textContent);

/** Every section button in the timetable. */
const gridSections = () =>
  within(screen.getByRole("table", { name: "Timetable" }))
    .queryAllByRole("button")
    .map((button) => button.textContent);

describe("ResultsStep", () => {
  it("sums up every option: hard violations, each rule's cost (off when switched off), weighted total, difference from #1", () => {
    renderResults();
    expect(summaryRow(1)).toEqual(["1", "0", "off", "off", "off", "off", "off", "0", "0", "-", "Show option 1"]);
    expect(summaryRow(2)).toEqual(["2", "0", "off", "off", "off", "off", "off", "1", "20", "3 sections", "Show option 2"]);
    expect(summaryRow(3)).toEqual(["3", "1", "off", "off", "off", "off", "off", "0", "0", "1 section", "Show option 3"]);
  });

  it("shows option 1's timetable first: one row per start time, one column per weekday", () => {
    renderResults();
    expect(screen.getByRole("heading", { name: "Option 1" })).toBeDefined();
    const nine = ["ENG 101-01, Hall A, BAKER, to 09:50", "ENG 110-01, Lab C, ADAMS, to 09:50", "ENG 202-01, Hall B, CHEN, to 09:50"];
    expect(gridCell("09:00", 0)).toEqual(nine);
    expect(gridCell("09:00", 1)).toEqual([]);
    expect(gridCell("09:00", 4)).toEqual(nine);
    expect(gridCell("15:00", 2)).toEqual(["ENG 401-01, Hall A, EVANS, to 15:50"]);
    expect(screen.getByText("No hard rules broken.")).toBeDefined();
    expect(screen.getByText("Soft rules broken (0)")).toBeDefined();
  });

  it("shows another option, with its violations and the sections it left out", async () => {
    const user = renderResults();
    await user.click(screen.getByRole("button", { name: "Show option 2" }));
    expect(screen.getByRole("heading", { name: "Option 2" })).toBeDefined();
    expect(gridCell("10:00", 0)).toEqual(["ENG 150-01, Hall A, BAKER, to 10:50", "ENG 302-01, Hall B, DIAZ, to 10:50"]);
    expect(screen.getByText("Soft rules broken (1)")).toBeDefined();

    await user.click(screen.getByRole("button", { name: "Show option 3" }));
    expect(screen.getByText("Hard rules broken (needs admin review):")).toBeDefined();
    expect(screen.getByText("ENG 401-01 has no time, room or instructor yet (unscheduled)")).toBeDefined();
    expect(gridCell("15:00", 0)).toEqual([]);
    await user.click(screen.getByRole("button", { name: "ENG 401-01" }));
    expect(screen.getByText("Not placed: none of those fit with the rest of the schedule.")).toBeDefined();
  });

  it("filters the timetable by instructor, room and course", async () => {
    const user = renderResults();
    await user.selectOptions(screen.getByLabelText("Instructor"), "CHEN");
    expect(new Set(gridSections())).toEqual(
      new Set(["ENG 202-01, Hall B, CHEN, to 09:50", "ENG 201-01, Hall A, CHEN, to 11:50"]),
    );
    await user.selectOptions(screen.getByLabelText("Room"), "Hall A");
    expect(new Set(gridSections())).toEqual(new Set(["ENG 201-01, Hall A, CHEN, to 11:50"]));
    await user.selectOptions(screen.getByLabelText("Instructor"), "");
    await user.selectOptions(screen.getByLabelText("Room"), "");
    await user.selectOptions(screen.getByLabelText("Course"), "ENG 350");
    expect(gridSections()).toEqual(Array(3).fill("ENG 350-01, Hall A, DIAZ, to 14:50"));
  });

  it("answers why here? for a section clicked in the timetable", async () => {
    const user = renderResults();
    // Monday's: the same section has a button on each day it meets.
    await user.click(screen.getAllByRole("button", { name: /^ENG 101-01,/ })[0]);
    expect(screen.getByRole("heading", { name: "Why here? ENG 101-01" })).toBeDefined();
    expect(screen.getByText("Chosen: MWF 09:00-09:50, Hall A, Dr. Baker (BAKER).")).toBeDefined();
  });

  it("has no published row or column when there is nothing to compare with", () => {
    renderResults();
    expect(screen.queryByRole("columnheader", { name: "Differs from published" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Show published" })).toBeNull();
    expect(screen.queryByText(/published timetable:/)).toBeNull();
  });

  it("scores the published timetable like the options, and says how far each option is from it", () => {
    renderResults(null, fourSlots());
    expect(screen.getByRole("columnheader", { name: "Differs from published" })).toBeDefined();
    expect(summaryRow("published")).toEqual(["Published", "0", ...off, "1", "20", "3 sections", "-", "Show published"]);
    expect(summaryRow(1)).toEqual(["1", "0", ...off, "0", "0", "-", "3 sections", "Show option 1"]);
    expect(summaryRow(2)).toEqual(["2", "0", ...off, "1", "20", "3 sections", "0 sections", "Show option 2"]);
  });

  it("marks the sections an option places at another time or with another instructor than published", async () => {
    const user = renderResults(null, fourSlots());
    expect(gridCell("11:00", 0)).toEqual([
      "ENG 201-01, Hall A, CHEN, to 11:50",
      "ENG 301-01, Hall B, DIAZ, to 11:50",
      "* ENG 302-01, Lab C, FOX, to 11:50",
    ]);
    expect(gridCell("14:00", 0)).toEqual(["* ENG 350-01, Hall A, DIAZ, to 14:50"]);
    expect(screen.getByText("* = a different time or instructor from the published timetable: 3 of 9 sections.")).toBeDefined();

    await user.click(screen.getByRole("button", { name: "Show option 2" }));
    expect(gridSections().some((text) => text?.startsWith("*"))).toBe(false);
    expect(screen.getByText("* = a different time or instructor from the published timetable: 0 of 9 sections.")).toBeDefined();
  });

  it("shows the published timetable itself, with why here? and its violations", async () => {
    const user = renderResults(null, fourSlots());
    await user.click(screen.getByRole("button", { name: "Show published" }));
    expect(screen.getByRole("heading", { name: "Published timetable" })).toBeDefined();
    expect(gridSections().some((text) => text?.startsWith("*"))).toBe(false);
    expect(screen.queryByText(/published timetable:/)).toBeNull();
    expect(screen.getByText("Soft rules broken (1)")).toBeDefined();
    await user.click(screen.getAllByRole("button", { name: /^ENG 302-01,/ })[0]);
    expect(screen.getByText("Chosen: MWF 10:00-10:50, Hall B, Dr. Diaz (DIAZ).")).toBeDefined();
  });

  it("shows only the message when Stop came before any option was finished", () => {
    const { problem } = tinyOptions();
    render(<ResultsStep problem={problem} result={{ options: [], shortfall: "Stopped before the first one." }} />);
    expect(screen.getByText("Stopped before the first one.")).toBeDefined();
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByRole("heading", { name: /^Option/ })).toBeNull();
  });

  it("says plainly when fewer options than asked for could be found", () => {
    renderResults("Only 3 of the 4 options asked for could be found.");
    expect(screen.getByText("Only 3 of the 4 options asked for could be found.")).toBeDefined();
  });
});
