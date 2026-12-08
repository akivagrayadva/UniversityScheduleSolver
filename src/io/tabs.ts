import { isBlankRow, readCells, type CellReader } from "./cells.ts";

/**
 * Reading raw input tab by tab: the plumbing every tab checker uses
 * (validateCatalog.ts, validateTerm.ts). Raw input is the shape
 * samples/*.json and the workbook reader produce: one key per tab, each a
 * list of rows keyed by column name. cells.ts reads one cell; this file
 * reads tabs and rows, and collects the messages.
 */

// ---- Messages --------------------------------------------------------------

/** One problem or note, kept in parts so the Review step can group by tab. */
export interface InputMessage {
  /** Absent for a problem with the whole file. */
  tab?: string;
  /** The spreadsheet row (the header is row 1). Absent for a whole-tab problem. */
  row?: number;
  text: string;
}

/** Where messages are collected. Errors block solving; notes do not. */
export interface MessageLog {
  errors: InputMessage[];
  notes: InputMessage[];
}

/** "Sections row 14: ...", "Courses: ...", or just the text. */
export function formatMessage({ tab, row, text }: InputMessage): string {
  if (tab === undefined) return text;
  return row === undefined ? `${tab}: ${text}` : `${tab} row ${row}: ${text}`;
}

// ---- Tabs ------------------------------------------------------------------

export type TabName =
  | "Courses"
  | "Prerequisites"
  | "TakeTogether"
  | "Qualifications"
  | "Instructors"
  | "Rooms"
  | "TimeSlots"
  | "Blackouts"
  | "Sections"
  | "ConflictGroups"
  | "Settings";

/** One spreadsheet row: column name -> cell. */
export type Row = Record<string, unknown>;

/** Every tab's rows, after the shape check. Optional tabs left out are []. */
export type Tabs = Record<TabName, Row[]>;

/**
 * The shape check: is this a set of tabs, is every required tab there and a
 * list of rows, and is every row a set of cells? Returns null if not, with
 * every structural problem logged; the tabs are not checked any further,
 * since rows inside a broken workbook would only give confusing messages.
 */
export function readTabs(raw: unknown, log: MessageLog): Tabs | null {
  if (!isRow(raw)) {
    log.errors.push({ text: "The file can't be read as a workbook (expected tabs such as Courses and Sections)" });
    return null;
  }
  const errorsBefore = log.errors.length;

  const tab = (name: TabName, required: boolean): Row[] => {
    const rows: unknown = raw[name];
    if (rows === undefined) {
      if (required) log.errors.push({ tab: name, text: "tab is missing" });
      return [];
    }
    if (!Array.isArray(rows)) {
      log.errors.push({ tab: name, text: "can't be read (expected a list of rows)" });
      return [];
    }
    const list: unknown[] = rows;
    list.forEach((row, index) => {
      if (!isRow(row)) log.errors.push({ tab: name, row: rowNumber(index), text: "can't be read (expected a row of cells)" });
    });
    return list.filter(isRow);
  };

  // In PLAN.md's order, which is also the order their messages appear in.
  const REQUIRED = true;
  const OPTIONAL = false;
  const tabs: Tabs = {
    Courses: tab("Courses", REQUIRED),
    Prerequisites: tab("Prerequisites", OPTIONAL),
    TakeTogether: tab("TakeTogether", OPTIONAL),
    Qualifications: tab("Qualifications", REQUIRED),
    Instructors: tab("Instructors", REQUIRED),
    Rooms: tab("Rooms", REQUIRED),
    TimeSlots: tab("TimeSlots", REQUIRED),
    Blackouts: tab("Blackouts", OPTIONAL),
    Sections: tab("Sections", REQUIRED),
    ConflictGroups: tab("ConflictGroups", REQUIRED),
    Settings: tab("Settings", REQUIRED),
  };

  // An extra tab is harmless, but it is often a misspelling ("Section").
  for (const name of Object.keys(raw)) {
    if (!(name in tabs)) log.notes.push({ tab: name, text: "not a tab Course Correction uses; ignored" });
  }

  return log.errors.length > errorsBefore ? null : tabs;
}

// ---- Rows ------------------------------------------------------------------

/** A value read from one row, with the row's number for later messages ("already on row 2"). */
export interface FromRow<T> {
  row: number;
  value: T;
}

/**
 * The loop every tab checker uses. For each row: give `read` a fresh cell
 * reader, then log that row's problems with tab and row number. Returns
 * only the rows that came through clean (no problems, value not null).
 * `read` may add problems of its own with cells.problems.push(...).
 * Completely blank rows are skipped without a message.
 */
export function readRows<T>(
  tab: TabName,
  rows: Row[],
  log: MessageLog,
  read: (cells: CellReader) => T | null,
): FromRow<T>[] {
  const results: FromRow<T>[] = [];
  rows.forEach((cellsByColumn, index) => {
    if (isBlankRow(cellsByColumn)) return;
    const row = rowNumber(index);
    const cells = readCells(cellsByColumn);
    const value = read(cells);
    for (const text of cells.problems) log.errors.push({ tab, row, text });
    if (value !== null && cells.problems.length === 0) results.push({ row, value });
  });
  return results;
}

// ---- Shared readers ----------------------------------------------------------

/**
 * Every id written in `column` on any row of a tab, including rows dropped
 * for other problems. References from other tabs are checked against
 * this, so a Courses row dropped for, say, a bad level doesn't also make
 * every mention of that course elsewhere an error: one typo, one message.
 */
export function idsOnTab(rows: Row[], column = "id"): Set<string> {
  const ids = new Set<string>();
  for (const row of rows) {
    const id = readCells(row).optionalText(column);
    if (id !== "") ids.add(id);
  }
  return ids;
}

/**
 * A required id that must name something on another tab, e.g. a course on
 * the Courses tab: "requires 'ENG 999' is not on the Courses tab".
 */
export function readReference(cells: CellReader, column: string, known: Set<string>, tab: TabName): string | null {
  const id = cells.text(column);
  if (id === null) return null;
  if (!known.has(id)) {
    cells.problems.push(`${column} '${id}' is not on the ${tab} tab`);
    return null;
  }
  return id;
}

/**
 * A required cell run through `parse`. If parse can't read it, the problem
 * is "<column> '<text>' <expected>", e.g. "start '9am' must be a 24-hour time...".
 */
export function readParsed<T>(
  cells: CellReader,
  column: string,
  parse: (text: string) => T | null,
  expected: string,
): T | null {
  const text = cells.text(column);
  if (text === null) return null;
  const value = parse(text);
  if (value === null) cells.problems.push(`${column} '${text}' ${expected}`);
  return value;
}

/**
 * Keeps the first row for each key. Every later row with the same key is
 * an error naming the first: "id 'ENG 101' is already used on row 2".
 * `describe` turns a key into words for the message.
 */
export function withoutDuplicates<T>(
  tab: TabName,
  items: FromRow<T>[],
  log: MessageLog,
  keyOf: (value: T) => string,
  describe: (key: string) => string,
): T[] {
  const firstRow = new Map<string, number>();
  const kept: T[] = [];
  for (const { row, value } of items) {
    const key = keyOf(value);
    const first = firstRow.get(key);
    if (first === undefined) {
      firstRow.set(key, row);
      kept.push(value);
    } else {
      log.errors.push({ tab, row, text: `${describe(key)} is already used on row ${first}` });
    }
  }
  return kept;
}

/**
 * For the group tabs (TakeTogether, ConflictGroups): (group, member) rows
 * gathered into groups, in the order each group first appears. `column`
 * names the member column ("course", "section"); each member must be in
 * `known` (the ids on `knownTab`). A member repeated in one group is merged.
 *
 * A group needs at least two members, unless one of its rows was already
 * reported: then it may only look small because that row was dropped, and
 * a second message would just repeat the first.
 */
export function readGroups(
  tab: TabName,
  rows: Row[],
  log: MessageLog,
  column: string,
  known: Set<string>,
  knownTab: TabName,
): { id: string; members: string[] }[] {
  const groupsWithBadRows = new Set<string>();
  const memberships = readRows(tab, rows, log, (cells) => {
    const group = cells.text("group");
    const member = readReference(cells, column, known, knownTab);
    if (group === null || member === null) {
      if (group !== null) groupsWithBadRows.add(group);
      return null;
    }
    return { group, member };
  });

  // Group -> its first row (for messages) and its members. A Map keeps
  // groups in first-seen order; a Set merges repeated members.
  const groups = new Map<string, { row: number; members: Set<string> }>();
  for (const { row, value } of memberships) {
    const found = groups.get(value.group);
    if (found) found.members.add(value.member);
    else groups.set(value.group, { row, members: new Set([value.member]) });
  }

  const result: { id: string; members: string[] }[] = [];
  for (const [id, { row, members }] of groups) {
    if (members.size >= 2) {
      result.push({ id, members: [...members] });
    } else if (!groupsWithBadRows.has(id)) {
      const only = [...members][0];
      log.errors.push({ tab, row, text: `group '${id}' has only one ${column} (${only}); a group needs at least two` });
    }
  }
  return result;
}

// ---- Helpers ---------------------------------------------------------------

/** The spreadsheet row of the row at `index`: the header is row 1, so data starts at 2. */
function rowNumber(index: number): number {
  return index + 2;
}

/** A plain object: not null, not a list. Used for both the workbook and each row. */
function isRow(value: unknown): value is Row {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
