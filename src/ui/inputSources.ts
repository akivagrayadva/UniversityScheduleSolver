/**
 * Where the Load step's input comes from (PLAN.md, User interface): the
 * bundled samples, an uploaded JSON file, and the template to download.
 * Plain TypeScript, tested in Node; LoadStep.tsx only shows it.
 *
 * Until spreadsheets can be read (M6), input is JSON in the shape the
 * workbook reader will produce: one key per tab, each a list of rows.
 */
import ewuCatalog from "../../samples/ewu-catalog.json";
import ewuFall2025Expected from "../../samples/ewu-fall-2025.expected.json";
import ewuFall2025 from "../../samples/ewu-fall-2025.json";
import ewuSpring2026Expected from "../../samples/ewu-spring-2026.expected.json";
import ewuSpring2026 from "../../samples/ewu-spring-2026.json";
import ewuWinter2026Expected from "../../samples/ewu-winter-2026.expected.json";
import ewuWinter2026 from "../../samples/ewu-winter-2026.json";
import impossible from "../../samples/impossible.json";
import tiny from "../../samples/tiny.json";
import type { Schedule } from "../model/types.ts";

export interface BundledSample {
  id: string;
  /** What the admin sees in the list. */
  label: string;
  /** The input, as a file would give it (validateInput checks it like any other). */
  raw: unknown;
  /**
   * The timetable the department actually published for this term, if
   * the sample has one (the EWU terms), so Results can compare the
   * solver's options with it.
   */
  published?: Schedule;
}

/** What the Load step hands on: a name to show, the raw input, and a published timetable if there is one. */
export interface LoadedInput {
  name: string;
  raw: unknown;
  published?: Schedule;
}

/** A bundled sample as the Load step hands it on. */
export function sampleInput(sample: BundledSample): LoadedInput {
  return { name: sample.label, raw: sample.raw, published: sample.published };
}

/** An expected file's assignments (samples/ewu-*.expected.json) as a Schedule. */
function publishedSchedule(expected: { assignments: { section: string; slot: string; room: string; instructor: string }[] }): Schedule {
  return new Map(expected.assignments.map(({ section, slot, room, instructor }) => [section, { slot, room, instructor }]));
}

/**
 * The samples the app ships with (samples/README.md), so the whole solver
 * can be tried without a file. Each EWU term is the shared catalogue plus
 * that term's tabs, merged the way the tests merge them.
 */
export const BUNDLED_SAMPLES: readonly BundledSample[] = [
  { id: "tiny", label: "Tiny example: an English pathway (9 sections)", raw: tiny },
  {
    id: "ewu-fall-2025",
    label: "Real department: EWU computer science, fall 2025 (46 sections, with its published timetable)",
    raw: { ...ewuCatalog, ...ewuFall2025 },
    published: publishedSchedule(ewuFall2025Expected),
  },
  {
    id: "ewu-winter-2026",
    label: "Real department: EWU computer science, winter 2026 (44 sections, with its published timetable)",
    raw: { ...ewuCatalog, ...ewuWinter2026 },
    published: publishedSchedule(ewuWinter2026Expected),
  },
  {
    id: "ewu-spring-2026",
    label: "Real department: EWU computer science, spring 2026 (48 sections, with its published timetable)",
    raw: { ...ewuCatalog, ...ewuSpring2026 },
    published: publishedSchedule(ewuSpring2026Expected),
  },
  { id: "impossible", label: "Over-constrained example: tiny with too few slots (9 sections)", raw: impossible },
];

/** An uploaded file's contents as raw input, or a plain-language reason it can't be read. */
export type ParsedFile = { raw: unknown } | { error: string };

/**
 * Reads an uploaded file's text as JSON. Never throws: a file that is not
 * JSON (a spreadsheet, a text note) gets a message naming it. Whether the
 * JSON is a valid input is validateInput's job, not this one's.
 */
export function parseInputFile(fileName: string, text: string): ParsedFile {
  try {
    return { raw: JSON.parse(text) };
  } catch (error) {
    // JSON.parse throws only SyntaxError, whose text says where reading stopped.
    return { error: `${fileName} can't be read: it is not a JSON file (${String(error)}). Load a .json file shaped like the template.` };
  }
}

/** The name the template downloads under. */
export const TEMPLATE_FILE_NAME = "course-correction-template.json";

/**
 * A link target that downloads the template: tiny.json, a complete,
 * filled-in example to replace with one's own data. A data URL, so no
 * file needs to be hosted separately.
 */
export function templateHref(): string {
  return `data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(tiny, null, 2))}`;
}
