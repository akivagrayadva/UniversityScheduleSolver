// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import ewuCatalog from "../../samples/ewu-catalog.json";
import ewuFall2025 from "../../samples/ewu-fall-2025.json";
import tiny from "../../samples/tiny.json";
import { ewuReference } from "../testing/problem.ts";
import { BUNDLED_SAMPLES, TEMPLATE_FILE_NAME } from "./inputSources.ts";
import { LoadStep } from "./LoadStep.tsx";

afterEach(cleanup);

const FALL_2025 = BUNDLED_SAMPLES.findIndex((sample) => sample.id === "ewu-fall-2025");

/** The Load step showing the first sample (tiny), unless told otherwise. */
const renderLoadStep = (onLoad = vi.fn(), sampleIndex = 0, onSampleChange = vi.fn()) =>
  render(<LoadStep sampleIndex={sampleIndex} onSampleChange={onSampleChange} onLoad={onLoad} />);

const jsonFile = (name: string, text: string) => new File([text], name, { type: "application/json" });

describe("LoadStep", () => {
  it("loads the sample shown", async () => {
    const user = userEvent.setup();
    const onLoad = vi.fn();
    renderLoadStep(onLoad);
    await user.click(screen.getByRole("button", { name: "Load sample" }));
    expect(onLoad).toHaveBeenLastCalledWith({ name: expect.stringContaining("Tiny"), raw: tiny });
  });

  it("hands a pick from the list to the page, which keeps it", async () => {
    const user = userEvent.setup();
    const onSampleChange = vi.fn();
    renderLoadStep(vi.fn(), 0, onSampleChange);
    await user.selectOptions(screen.getByLabelText("Sample data"), "ewu-fall-2025");
    expect(onSampleChange).toHaveBeenCalledWith(FALL_2025);
  });

  it("loads an EWU term with its published timetable", async () => {
    const user = userEvent.setup();
    const onLoad = vi.fn();
    renderLoadStep(onLoad, FALL_2025);
    expect((screen.getByLabelText("Sample data") as HTMLSelectElement).value).toBe("ewu-fall-2025");
    await user.click(screen.getByRole("button", { name: "Load sample" }));
    expect(onLoad).toHaveBeenLastCalledWith({
      name: expect.stringContaining("fall 2025"),
      raw: { ...ewuCatalog, ...ewuFall2025 },
      published: ewuReference("fall-2025").schedule,
    });
  });

  it("loads an uploaded JSON file under its own name", async () => {
    const user = userEvent.setup();
    const onLoad = vi.fn();
    renderLoadStep(onLoad);
    await user.upload(screen.getByLabelText("Your own file (.json)"), jsonFile("my-department.json", JSON.stringify(tiny)));
    // An uploaded file has no published timetable to compare with.
    expect(onLoad).toHaveBeenCalledWith({ name: "my-department.json", raw: tiny });
    expect(onLoad.mock.calls[0][0].published).toBeUndefined();
  });

  it("explains a file that is not JSON, and loads nothing", async () => {
    const user = userEvent.setup();
    const onLoad = vi.fn();
    renderLoadStep(onLoad);
    await user.upload(screen.getByLabelText("Your own file (.json)"), jsonFile("notes.json", "this is not json"));
    expect((await screen.findByRole("alert")).textContent).toMatch(/^notes\.json can't be read: it is not a JSON file/);
    expect(onLoad).not.toHaveBeenCalled();
  });

  it("does nothing when the file picker is closed without choosing a file", () => {
    const onLoad = vi.fn();
    renderLoadStep(onLoad);
    fireEvent.change(screen.getByLabelText("Your own file (.json)"), { target: { files: [] } });
    expect(onLoad).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("offers the template as a download", () => {
    renderLoadStep();
    const link = screen.getByRole("link", { name: "Download a template" });
    expect(link.getAttribute("download")).toBe(TEMPLATE_FILE_NAME);
    expect(link.getAttribute("href")).toMatch(/^data:application\/json/);
  });
});
