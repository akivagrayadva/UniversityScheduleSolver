// @vitest-environment jsdom
// UI tests run in a simulated browser (jsdom); every other test runs in plain
// Node, so the solver core stays provably free of DOM APIs.
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import tiny from "../../samples/tiny.json";
import App from "./App.tsx";

afterEach(cleanup);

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

  it("solves and shows the results under Review, so the admin can change something and solve again", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: "Load sample" }));
    await user.click(screen.getByRole("button", { name: "Solve" }));
    expect(screen.getByRole("heading", { name: "Step 3: Results" })).toBeDefined();
    expect(screen.getAllByRole("button", { name: /^Show option/ })).toHaveLength(3);

    await user.clear(screen.getByLabelText("Number of options"));
    await user.type(screen.getByLabelText("Number of options"), "1");
    await user.click(screen.getByRole("button", { name: "Solve" }));
    expect(screen.getAllByRole("button", { name: /^Show option/ })).toHaveLength(1);

    await user.click(screen.getByRole("button", { name: "Load a different file" }));
    expect(screen.queryByRole("heading", { name: "Step 3: Results" })).toBeNull();
  });

  it("starts each new set of results from option 1, unfiltered", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: "Load sample" }));
    await user.click(screen.getByRole("button", { name: "Solve" }));
    await user.click(screen.getByRole("button", { name: "Show option 2" }));
    await user.selectOptions(screen.getByLabelText("Course"), "ENG 101");
    await user.click(screen.getByRole("button", { name: "Solve" }));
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
