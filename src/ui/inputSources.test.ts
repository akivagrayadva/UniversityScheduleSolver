import { describe, expect, it } from "vitest";
import tiny from "../../samples/tiny.json";
import { checkSchedule } from "../checker/checkSchedule.ts";
import { buildProblem } from "../io/buildProblem.ts";
import { validateInput } from "../io/validateInput.ts";
import { ewuReference, hardOnly } from "../testing/problem.ts";
import { BUNDLED_SAMPLES, parseInputFile, TEMPLATE_FILE_NAME, templateHref } from "./inputSources.ts";

describe("BUNDLED_SAMPLES", () => {
  it("offers tiny, the three real EWU terms and the over-constrained example, each valid as is", () => {
    const sectionCounts = BUNDLED_SAMPLES.map((sample) => {
      const { errors, input } = validateInput(sample.raw);
      expect(errors, sample.id).toEqual([]);
      return [sample.id, input?.sections.length];
    });
    expect(sectionCounts).toEqual([
      ["tiny", 9],
      ["ewu-fall-2025", 46],
      ["ewu-winter-2026", 44],
      ["ewu-spring-2026", 48],
      ["impossible", 9],
    ]);
  });
});

describe("BUNDLED_SAMPLES' published timetables", () => {
  it("come with the EWU terms only: the timetable the department actually published", () => {
    expect(BUNDLED_SAMPLES.filter((sample) => sample.published).map((sample) => sample.id)).toEqual([
      "ewu-fall-2025",
      "ewu-winter-2026",
      "ewu-spring-2026",
    ]);
    for (const term of ["fall-2025", "winter-2026", "spring-2026"] as const) {
      const sample = BUNDLED_SAMPLES.find((s) => s.id === `ewu-${term}`);
      expect(sample?.published).toEqual(ewuReference(term).schedule);
    }
  });

  it("place every section without breaking a hard rule, so they can be scored like any option", () => {
    for (const sample of BUNDLED_SAMPLES.filter((s) => s.published)) {
      const { input } = validateInput(sample.raw);
      if (input === null || sample.published === undefined) throw new Error(`${sample.id} should validate`);
      expect(sample.published.size, sample.id).toBe(input.sections.length);
      expect(hardOnly(checkSchedule(sample.published, buildProblem(input))), sample.id).toEqual([]);
    }
  });
});

describe("parseInputFile", () => {
  it("reads a JSON file's text into the raw input validateInput takes", () => {
    expect(parseInputFile("tiny.json", JSON.stringify(tiny))).toEqual({ raw: tiny });
  });

  it("says plainly, without throwing, when a file is not JSON at all", () => {
    const parsed = parseInputFile("schedule.xlsx", "PK\u0003\u0004 not json");
    expect("error" in parsed && parsed.error).toMatch(/^schedule\.xlsx can't be read: it is not a JSON file \(.+\)\. Load a \.json file shaped like the template\.$/);
  });
});

describe("templateHref", () => {
  it("downloads tiny.json, the filled-in example, as the template", () => {
    const href = templateHref();
    const prefix = "data:application/json;charset=utf-8,";
    expect(href.startsWith(prefix)).toBe(true);
    expect(JSON.parse(decodeURIComponent(href.slice(prefix.length)))).toEqual(tiny);
    expect(TEMPLATE_FILE_NAME).toBe("course-correction-template.json");
  });
});
