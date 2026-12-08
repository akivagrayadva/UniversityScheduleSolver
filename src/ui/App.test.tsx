// @vitest-environment jsdom
// UI tests run in a simulated browser (jsdom); every other test runs in plain
// Node, so the solver core stays provably free of DOM APIs.
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import tiny from "../../samples/tiny.json";
import { keptOption, tinyOptions } from "../testing/options.ts";
import { tinyInput, tinyProblem, tinyReference } from "../testing/problem.ts";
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

/** Loads tiny and clicks Solve, on a fake solver. */
async function solveTiny() {
  const { solver, batches } = fakeSolver();
  const user = userEvent.setup();
  render(<App solver={solver} />);
  await user.click(screen.getByRole("button", { name: "Load sample" }));
  await user.click(screen.getByRole("button", { name: "Solve" }));
  return { user, batches };
}

const solveButton = () => screen.getByRole("button", { name: "Solve" }) as HTMLButtonElement;
const optionButtons = () => screen.queryAllByRole("button", { name: /^Show option/ });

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

  it("starts at Load, checks what is loaded, and can go back to load something else", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: "Load sample" }));
    expect(screen.getByRole("heading", { name: "Step 2: Review" })).toBeDefined();
    expect(screen.getByText(/No problems found/)).toBeDefined();
    await user.click(screen.getByRole("button", { name: "Load a different file" }));
    expect(screen.getByRole("button", { name: "Load sample" })).toBeDefined();
  });

  it("hands the solver what the admin asked for, and shows progress until the batch is done", async () => {
    const { batches } = await solveTiny();
    expect(batches).toHaveLength(1);
    const input = tinyInput();
    expect(batches[0].request).toEqual(batchRequest(input, input.settings, 3, 1));
    expect(screen.getByText("Building option 1 of 3...")).toBeDefined();
    expect(solveButton().disabled).toBe(true);

    const { result } = tinyOptions();
    batches[0].send({ type: "option", option: result.options[0], kept: 1 });
    expect(screen.getByText("Building option 2 of 3...")).toBeDefined();

    batches[0].send({ type: "done", result });
    expect(optionButtons()).toHaveLength(3);
    expect(screen.queryByText(/^Building option/)).toBeNull();
    expect(solveButton().disabled).toBe(false);
    expect(batches[0].stopped).toBe(false);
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
    expect(solveButton().disabled).toBe(false);
  });

  it("says so when stopped before any option was finished", async () => {
    const { user } = await solveTiny();
    await user.click(screen.getByRole("button", { name: "Stop" }));
    expect(screen.getByText("Stopped before the first of the 3 options asked for was finished.")).toBeDefined();
    expect(optionButtons()).toHaveLength(0);
  });

  it("says plainly when the solver fails, and lets the admin try again", async () => {
    const { batches } = await solveTiny();
    batches[0].send({ type: "failed", message: "Uncaught Error: unknown id" });
    expect(screen.getByRole("alert").textContent).toBe("The solver stopped with an error: Uncaught Error: unknown id");
    expect(screen.queryByText(/^Building option/)).toBeNull();
    expect(solveButton().disabled).toBe(false);
  });

  it("stops a running solve when the admin loads a different file", async () => {
    const { user, batches } = await solveTiny();
    await user.click(screen.getByRole("button", { name: "Load a different file" }));
    expect(batches[0].stopped).toBe(true);
    expect(screen.queryByRole("heading", { name: "Step 3: Results" })).toBeNull();
  });

  it("shows the results under Review, so the admin can change something and solve again", async () => {
    const { user, batches } = await solveTiny();
    const { result } = tinyOptions();
    batches[0].send({ type: "done", result });
    expect(optionButtons()).toHaveLength(3);

    await user.clear(screen.getByLabelText("Number of options"));
    await user.type(screen.getByLabelText("Number of options"), "1");
    await user.click(solveButton());
    expect(batches[1].request.count).toBe(1);
    expect(optionButtons()).toHaveLength(0); // the old results go while the new batch runs
    batches[1].send({ type: "done", result: { ...result, options: result.options.slice(0, 1) } });
    expect(optionButtons()).toHaveLength(1);

    await user.click(screen.getByRole("button", { name: "Load a different file" }));
    expect(screen.queryByRole("heading", { name: "Step 3: Results" })).toBeNull();
    expect(batches[1].stopped).toBe(false); // it had finished: nothing to stop
  });

  it("starts each new set of results from option 1, unfiltered", async () => {
    const { user, batches } = await solveTiny();
    const { result } = tinyOptions();
    batches[0].send({ type: "done", result });
    await user.click(screen.getByRole("button", { name: "Show option 2" }));
    await user.selectOptions(screen.getByLabelText("Course"), "ENG 101");
    await user.click(solveButton());
    batches[1].send({ type: "done", result });
    expect(screen.getByRole("heading", { name: "Option 1" })).toBeDefined();
    expect((screen.getByLabelText("Course") as HTMLSelectElement).value).toBe("");
  });

  it("shows validation's own plain-language message for a file with a mistake", async () => {
    // Tiny with one typo: an instructor's maxSections written as a word.
    const broken = { ...tiny, Instructors: tiny.Instructors.map((row, i) => (i === 4 ? { ...row, maxSections: "two" } : row)) };
    const user = userEvent.setup();
    render(<App />);
    await user.upload(screen.getByLabelText("Your own file (.json)"), new File([JSON.stringify(broken)], "broken.json"));
    expect(await screen.findByText("Instructors row 6: maxSections 'two' is not a whole number")).toBeDefined();
  });
});
