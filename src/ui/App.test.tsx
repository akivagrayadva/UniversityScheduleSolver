// @vitest-environment jsdom
// UI tests run in a simulated browser (jsdom); every other test runs in plain
// Node, so the solver core stays provably free of DOM APIs.
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import tiny from "../../samples/tiny.json";
import { buildProblem } from "../io/buildProblem.ts";
import { rankOptions } from "../solver/solveMany.ts";
import { keptOption, tinyOptions } from "../testing/options.ts";
import { ewuInput, ewuReference, tinyInput, tinyProblem, tinyReference } from "../testing/problem.ts";
import type { BatchRequest } from "../worker/runBatch.ts";
import type { SolverClient, SolverMessage } from "../worker/solverClient.ts";
import App from "./App.tsx";
import { batchRequest } from "./review.ts";

afterEach(cleanup);

/**
 * A solver the test drives by hand (jsdom has no Worker): it records each
 * batch the page starts and whether the page stopped it, and the test
 * sends the batch's messages when it chooses.
 */
function fakeSolver() {
  const batches: { request: BatchRequest; send: (message: SolverMessage) => void; stopped: boolean }[] = [];
  const solver: SolverClient = {
    start(request, onMessage) {
      // act: let React finish redrawing before the test looks at the page.
      const batch = { request, send: (message: SolverMessage) => act(() => onMessage(message)), stopped: false };
      batches.push(batch);
      return () => {
        batch.stopped = true;
      };
    },
  };
  return { solver, batches };
}

/** Shows the app on a fake solver. */
function renderApp() {
  const { solver, batches } = fakeSolver();
  const user = userEvent.setup();
  render(<App solver={solver} />);
  return { user, batches };
}

/** Loads tiny and clicks Solve, on a fake solver. */
async function solveTiny() {
  const app = renderApp();
  await app.user.click(screen.getByRole("button", { name: "Load sample" }));
  await app.user.click(solveButton());
  return app;
}

// The step bar, and what it says and offers.
const stepBar = () => screen.getByRole("navigation", { name: "Steps" });
const stepTitle = () => within(stepBar()).getByText(/^Step \d of 3/).textContent;
const previous = () => within(stepBar()).getByRole("button", { name: "Previous" }) as HTMLButtonElement;
const next = () => within(stepBar()).getByRole("button", { name: "Next" }) as HTMLButtonElement;

/** Which steps' panes can be seen (role queries skip hidden panes). */
const visiblePanes = () =>
  ["Step 1: Load", "Step 2: Review", "Step 3: Results"].filter((name) => screen.queryByRole("heading", { name }));

const solveButton = () => screen.getByRole("button", { name: "Solve" }) as HTMLButtonElement;
const optionButtons = () => screen.queryAllByRole("button", { name: /^Show option/ });
const primeTime = () => screen.getByRole("combobox", { name: "Prefer prime-time slots" }) as HTMLSelectElement;

/** tiny's fiveSlots without ENG 401-01 (seed 1), then fiveSlots itself (seed 2): worst first. */
function twoKept() {
  const problem = tinyProblem();
  const five = tinyReference("fiveSlots").schedule;
  const unplaced = new Map(five);
  unplaced.delete("ENG 401-01");
  return [keptOption(unplaced, problem, 1), keptOption(five, problem, 2)];
}

describe("App", () => {
  it("shows the app's name and the promise that data stays in the browser", () => {
    render(<App />);
    expect(screen.getByRole("heading", { name: "Course Correction" })).toBeDefined();
    expect(screen.getByText(/nothing is uploaded or stored/)).toBeDefined();
  });

  it("shows one step at a time, starting at Load", () => {
    renderApp();
    expect(stepTitle()).toBe("Step 1 of 3: Load");
    expect(visiblePanes()).toEqual(["Step 1: Load"]);
    expect(previous().disabled).toBe(true);
    expect(next().disabled).toBe(false); // it loads the sample shown (next test)
  });

  it("loads the sample shown when Next is clicked on Load, as Load sample does", async () => {
    const { user } = renderApp();
    await user.click(next());
    expect(stepTitle()).toBe("Step 2 of 3: Review");
    expect(screen.getByText(/^Loaded: Tiny/)).toBeDefined();

    // Flipping to another sample: back, pick it, Next.
    await user.selectOptions(primeTime(), "High");
    await user.click(previous());
    await user.selectOptions(screen.getByLabelText("Sample data"), "ewu-fall-2025");
    await user.click(next());
    expect(stepTitle()).toBe("Step 2 of 3: Review");
    expect(screen.getByText(/^Loaded: .*fall 2025/)).toBeDefined();

    // And back again: a fresh Review of tiny, not the one left before.
    await user.click(previous());
    await user.selectOptions(screen.getByLabelText("Sample data"), "tiny");
    await user.click(next());
    expect(screen.getByText(/^Loaded: Tiny/)).toBeDefined();
    expect(primeTime().value).toBe("Off");
  });

  it("moves on to Review once something is loaded, and back to Load", async () => {
    const { user } = renderApp();
    await user.click(screen.getByRole("button", { name: "Load sample" }));
    expect(stepTitle()).toBe("Step 2 of 3: Review");
    expect(visiblePanes()).toEqual(["Step 2: Review"]);
    expect(screen.getByText(/No problems found/)).toBeDefined();
    expect(next().disabled).toBe(true); // nothing solved yet
    await user.selectOptions(primeTime(), "High");

    await user.click(previous());
    expect(stepTitle()).toBe("Step 1 of 3: Load");
    expect(visiblePanes()).toEqual(["Step 1: Load"]);
  });

  it("starts Review afresh when another file is loaded", async () => {
    const { user } = renderApp();
    await user.click(screen.getByRole("button", { name: "Load sample" }));
    await user.selectOptions(primeTime(), "High");
    await user.click(previous());
    await user.click(screen.getByRole("button", { name: "Load sample" }));
    expect(stepTitle()).toBe("Step 2 of 3: Review");
    expect(primeTime().value).toBe("Off");
  });

  it("hands the solver what the admin asked for, and shows progress on Results until the batch is done", async () => {
    const { batches } = await solveTiny();
    expect(stepTitle()).toBe("Step 3 of 3: Results");
    expect(visiblePanes()).toEqual(["Step 3: Results"]);
    expect(next().disabled).toBe(true);
    expect(batches).toHaveLength(1);
    const input = tinyInput();
    expect(batches[0].request).toEqual(batchRequest(input, input.settings, 3, 1));
    expect(screen.getByText("Building option 1 of 3...")).toBeDefined();

    const { result } = tinyOptions();
    batches[0].send({ type: "option", option: result.options[0], kept: 1 });
    expect(screen.getByText("Building option 2 of 3...")).toBeDefined();

    batches[0].send({ type: "done", result });
    expect(optionButtons()).toHaveLength(3);
    expect(screen.queryByText(/^Building option/)).toBeNull();
    expect(batches[0].stopped).toBe(false);
  });

  it("keeps solving while the admin looks back at Review, with Solve off until it is done", async () => {
    const { user, batches } = await solveTiny();
    await user.click(previous());
    expect(visiblePanes()).toEqual(["Step 2: Review"]);
    expect(solveButton().disabled).toBe(true);
    expect(next().disabled).toBe(false);
    await user.click(next());
    expect(screen.getByText("Building option 1 of 3...")).toBeDefined();
    expect(batches[0].stopped).toBe(false);

    batches[0].send({ type: "done", result: tinyOptions().result });
    await user.click(previous());
    expect(solveButton().disabled).toBe(false);
  });

  it("stops on request, keeping the options finished so far, best first", async () => {
    const { user, batches } = await solveTiny();
    const [unplaced, five] = twoKept();
    batches[0].send({ type: "option", option: unplaced, kept: 1 });
    batches[0].send({ type: "option", option: five, kept: 2 });
    await user.click(screen.getByRole("button", { name: "Stop" }));

    expect(batches[0].stopped).toBe(true);
    expect(screen.getByText("Stopped after 2 of the 3 options asked for. These are the ones finished, best first.")).toBeDefined();
    expect(optionButtons()).toHaveLength(2);
    // Option 1 is the perfect one, though it was finished second.
    expect(screen.getByText("No hard rules broken.")).toBeDefined();
  });

  it("says so when stopped before any option was finished", async () => {
    const { user } = await solveTiny();
    await user.click(screen.getByRole("button", { name: "Stop" }));
    expect(screen.getByText("Stopped before the first of the 3 options asked for was finished.")).toBeDefined();
    expect(optionButtons()).toHaveLength(0);
  });

  it("says plainly when the solver fails, and lets the admin try again", async () => {
    const { user, batches } = await solveTiny();
    batches[0].send({ type: "failed", message: "Uncaught Error: unknown id" });
    expect(screen.getByRole("alert").textContent).toBe("The solver stopped with an error: Uncaught Error: unknown id");
    expect(screen.queryByText(/^Building option/)).toBeNull();
    await user.click(previous());
    expect(solveButton().disabled).toBe(false);
  });

  it("stops a running solve, and drops old results, when another file is loaded", async () => {
    const { user, batches } = await solveTiny();
    await user.click(previous());
    await user.click(previous());
    await user.click(screen.getByRole("button", { name: "Load sample" }));
    expect(batches[0].stopped).toBe(true);
    expect(stepTitle()).toBe("Step 2 of 3: Review");
    expect(next().disabled).toBe(true);
  });

  it("keeps the results while the admin goes back to change something, then shows the new ones", async () => {
    const { user, batches } = await solveTiny();
    const { result } = tinyOptions();
    batches[0].send({ type: "done", result });
    await user.click(previous());
    await user.selectOptions(primeTime(), "High");
    await user.click(next());
    expect(optionButtons()).toHaveLength(3);
    await user.click(previous());
    expect(primeTime().value).toBe("High"); // Review kept, unsolved changes and all

    await user.clear(screen.getByLabelText("Number of options"));
    await user.type(screen.getByLabelText("Number of options"), "1");
    await user.click(solveButton());
    expect(stepTitle()).toBe("Step 3 of 3: Results");
    expect(batches[1].request.count).toBe(1);
    expect(optionButtons()).toHaveLength(0); // the old results go while the new batch runs
    batches[1].send({ type: "done", result: { ...result, options: result.options.slice(0, 1) } });
    expect(optionButtons()).toHaveLength(1);
  });

  it("starts each new set of results from option 1, unfiltered", async () => {
    const { user, batches } = await solveTiny();
    const { result } = tinyOptions();
    batches[0].send({ type: "done", result });
    await user.click(screen.getByRole("button", { name: "Show option 2" }));
    await user.selectOptions(screen.getByLabelText("Course"), "ENG 101");
    await user.click(previous());
    await user.click(solveButton());
    batches[1].send({ type: "done", result });
    expect(screen.getByRole("heading", { name: "Option 1" })).toBeDefined();
    expect((screen.getByLabelText("Course") as HTMLSelectElement).value).toBe("");
  });

  it("brings an EWU term's published timetable to Results, to compare with the solver's options", async () => {
    const { user, batches } = renderApp();
    await user.selectOptions(screen.getByLabelText("Sample data"), "ewu-fall-2025");
    await user.click(screen.getByRole("button", { name: "Load sample" }));
    await user.click(solveButton());
    // One option: the published timetable itself, so it differs from published in 0 sections.
    const problem = buildProblem(ewuInput("fall-2025"));
    const options = rankOptions([keptOption(ewuReference("fall-2025").schedule, problem, 1)], problem);
    batches[0].send({ type: "done", result: { options, solves: 1, discarded: 0, shortfall: null } });
    expect(screen.getByRole("button", { name: "Show published" })).toBeDefined();
    expect(screen.getByText("* = a different time or instructor from the published timetable: 0 of 46 sections.")).toBeDefined();
  });

  it("shows validation's own plain-language message for a file with a mistake", async () => {
    // Tiny with one typo: an instructor's maxSections written as a word.
    const broken = { ...tiny, Instructors: tiny.Instructors.map((row, i) => (i === 4 ? { ...row, maxSections: "two" } : row)) };
    const { user } = renderApp();
    await user.upload(screen.getByLabelText("Your own file (.json)"), new File([JSON.stringify(broken)], "broken.json"));
    expect(await screen.findByText("Instructors row 6: maxSections 'two' is not a whole number")).toBeDefined();
    expect(stepTitle()).toBe("Step 2 of 3: Review");
  });
});
