// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import tiny from "../../samples/tiny.json";
import { validateInput } from "../io/validateInput.ts";
import { tinyInput } from "../testing/problem.ts";
import { batchRequest } from "./review.ts";
import { ReviewStep } from "./ReviewStep.tsx";

afterEach(cleanup);

/** Shows the Review step for raw input (tiny unless given), with fake callbacks to watch. */
function renderReview(raw: unknown = tiny, solving = false) {
  const onSolve = vi.fn();
  const onBack = vi.fn();
  const user = userEvent.setup();
  render(
    <ReviewStep name="tiny.json" validation={validateInput(raw)} solving={solving} onSolve={onSolve} onBack={onBack} />,
  );
  return { user, onSolve, onBack };
}

/** The value a labelled menu or box shows right now. */
const valueOf = (label: string) => (screen.getByLabelText(label) as HTMLInputElement | HTMLSelectElement).value;

/** One row of the course-pairs table, as the text of its cells. */
const pairRow = (courses: string) =>
  within(screen.getByRole("row", { name: new RegExp(`^${courses}`) }))
    .getAllByRole("cell")
    .map((cell) => cell.textContent);

describe("ReviewStep", () => {
  it("solves the file as loaded: its own priorities, 3 options, seed 1", async () => {
    const { user, onSolve } = renderReview();
    expect(screen.getByText("No problems found.")).toBeDefined();
    expect(valueOf("Prefer prime-time slots")).toBe("Off");
    expect(valueOf("Avoid overlaps between courses students take together")).toBe("High");
    expect(valueOf("Number of options")).toBe("3");
    expect(valueOf("Seed")).toBe("1");

    await user.click(screen.getByRole("button", { name: "Solve" }));
    const input = tinyInput();
    expect(onSolve).toHaveBeenCalledExactlyOnceWith(batchRequest(input, input.settings, 3, 1));
  });

  it("hands the solver the admin's own priorities, number of options and seed", async () => {
    const { user, onSolve } = renderReview();
    await user.selectOptions(screen.getByLabelText("Prefer prime-time slots"), "High");
    await user.clear(screen.getByLabelText("Number of options"));
    await user.type(screen.getByLabelText("Number of options"), "5");
    await user.clear(screen.getByLabelText("Seed"));
    await user.type(screen.getByLabelText("Seed"), "7");
    await user.click(screen.getByRole("button", { name: "Solve" }));

    const input = tinyInput();
    expect(onSolve).toHaveBeenCalledExactlyOnceWith(batchRequest(input, { ...input.settings, primeTime: "High" }, 5, 7));
  });

  it("won't solve with a number of options or a seed out of range, and says why", async () => {
    const { user, onSolve } = renderReview();
    await user.clear(screen.getByLabelText("Number of options"));
    await user.type(screen.getByLabelText("Number of options"), "11");
    await user.click(screen.getByRole("button", { name: "Solve" }));
    expect(screen.getByRole("alert").textContent).toBe("Number of options must be a whole number from 1 to 10.");

    await user.clear(screen.getByLabelText("Number of options"));
    await user.type(screen.getByLabelText("Number of options"), "4");
    await user.clear(screen.getByLabelText("Seed"));
    await user.type(screen.getByLabelText("Seed"), "1.5");
    await user.click(screen.getByRole("button", { name: "Solve" }));
    expect(screen.getByRole("alert").textContent).toBe("Seed must be a whole number from 0 to 999999.");
    expect(onSolve).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText("Seed"));
    await user.type(screen.getByLabelText("Seed"), "2");
    await user.click(screen.getByRole("button", { name: "Solve" }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(onSolve).toHaveBeenCalledOnce();
  });

  it("lists the file's problems and offers no Solve until they are fixed", () => {
    const broken = { ...tiny, Instructors: tiny.Instructors.map((row, i) => (i === 4 ? { ...row, maxSections: "two" } : row)) };
    renderReview(broken);
    expect(screen.getByText("Instructors row 6: maxSections 'two' is not a whole number")).toBeDefined();
    expect(screen.queryByText("No problems found.")).toBeNull();
    expect(screen.queryByRole("button", { name: "Solve" })).toBeNull();
  });

  it("shows validation's notes, and the menus show the defaults it filled in", () => {
    const noPrimeTimeRow = { ...tiny, Settings: tiny.Settings.filter((row) => row.constraint !== "primeTime") };
    renderReview(noPrimeTimeRow);
    expect(screen.getByText("Settings: no row for primeTime; using Medium")).toBeDefined();
    expect(valueOf("Prefer prime-time slots")).toBe("Medium");
    expect(screen.getByRole("button", { name: "Solve" })).toBeDefined();
  });

  it("lists every pair of this term's courses: how it counts and why", async () => {
    const { user } = renderReview();
    await user.click(screen.getByText("Course pairs this term (36)"));
    expect(pairRow("ENG 202 & ENG 350")).toEqual([
      "ENG 202 & ENG 350",
      "could be taken together",
      "3",
      "neither requires the other; both depth 2",
    ]);
    expect(pairRow("ENG 101 & ENG 301")).toEqual([
      "ENG 101 & ENG 301",
      "one requires the other",
      "none: may share a time",
      "ENG 301 requires ENG 101 via ENG 201",
    ]);
  });

  it("offers no second Solve while one is running", async () => {
    const { user, onSolve } = renderReview(tiny, true);
    const solve = screen.getByRole("button", { name: "Solve" }) as HTMLButtonElement;
    expect(solve.disabled).toBe(true);
    await user.click(solve);
    expect(onSolve).not.toHaveBeenCalled();
  });

  it("goes back to Load when asked", async () => {
    const { user, onBack } = renderReview();
    await user.click(screen.getByRole("button", { name: "Load a different file" }));
    expect(onBack).toHaveBeenCalledOnce();
  });
});
