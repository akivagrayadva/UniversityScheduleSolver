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

  it("goes from Review to Results with what the admin asked for", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: "Load sample" }));
    await user.click(screen.getByRole("button", { name: "Solve" }));
    expect(screen.getByRole("heading", { name: "Step 3: Results" })).toBeDefined();
    expect(screen.getByText(/Asked for 3 options from seed 1/)).toBeDefined();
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
