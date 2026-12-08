// @vitest-environment jsdom
// UI tests run in a simulated browser (jsdom); every other test runs in plain
// Node, so the solver core stays provably free of DOM APIs.
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import App from "./App.tsx";

afterEach(cleanup);

describe("App", () => {
  it("shows the app's name and the promise that data stays in the browser", () => {
    render(<App />);
    expect(screen.getByRole("heading", { name: "Course Correction" })).toBeDefined();
    expect(screen.getByText(/nothing is uploaded or stored/)).toBeDefined();
  });
});
