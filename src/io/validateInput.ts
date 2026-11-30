import { findCycle, mustGet } from "../model/prereqGraph.ts";
import { formatWeeklyTime, parseClock, parseDays } from "../model/weeklyTime.ts";
import type {
  Blackout,
  Course,
  CourseId,
  Level,
  Prerequisite,
  Room,
  TakeTogetherGroup,
  TimeSlot,
  WeeklyTime,
} from "../model/types.ts";
import { isBlankRow, readCells, type CellReader } from "./cells.ts";

/**
 * The only place raw input is checked (PLAN.md, Input). Raw input is the
 * shape samples/*.json and the workbook reader produce: one key per tab,
 * each a list of rows keyed by column name.
 *
 * Built up in pieces: the plumbing here first, then one checker per tab;
 * validateInput itself is assembled once every tab has one.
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

// ---- Tabs with no references to other tabs ---------------------------------

/**
 * TimeSlots: each row becomes a TimeSlot whose id is its time
 * ("MWF 09:00-09:50"). Two rows with the same time are an error, even in
 * different groups, since the time IS the slot's name (PLAN.md).
 */
export function validateTimeSlots(rows: Row[], log: MessageLog): TimeSlot[] {
  const slots = readRows("TimeSlots", rows, log, (cells) => {
    const group = cells.text("group");
    const time = readWeeklyTime(cells);
    const primeTime = cells.choice("primeTime", ["Y", "N"]);
    if (group === null || time === null || primeTime === null) return null;
    return { ...time, id: formatWeeklyTime(time), group, primeTime: primeTime === "Y" };
  });
  return withoutDuplicates("TimeSlots", slots, log, (slot) => slot.id, (id) => `time ${id}`);
}

/** Blackouts (optional tab): named windows, Never (hard) or Avoid (soft). */
export function validateBlackouts(rows: Row[], log: MessageLog): Blackout[] {
  const blackouts = readRows("Blackouts", rows, log, (cells) => {
    const name = cells.text("name");
    const time = readWeeklyTime(cells);
    const rule = cells.choice("rule", ["Never", "Avoid"]);
    if (name === null || time === null || rule === null) return null;
    return { ...time, name, rule };
  });
  return blackouts.map(({ value }) => value);
}

/** Courses: unique ids, optional title, optional level (see readLevel). */
export function validateCourses(rows: Row[], log: MessageLog): Course[] {
  const courses = readRows("Courses", rows, log, (cells): Course | null => {
    const id = cells.text("id");
    const title = cells.optionalText("title");
    const level = readLevel(cells);
    if (id === null || level === null) return null;
    return title === "" ? { id, level } : { id, title, level };
  });
  return withoutDuplicates("Courses", courses, log, (course) => course.id, (id) => `id '${id}'`);
}

/** Level names in order: Freshman is level 1 ... Graduate is level 5 (types.ts, Level). */
const LEVEL_NAMES = ["Freshman", "Sophomore", "Junior", "Senior", "Graduate"];
const LEVELS: readonly Level[] = [0, 1, 2, 3, 4, 5];

/** The `level` cell: blank or 0 -> 0, a name (any case) or a number 1-5. */
function readLevel(cells: CellReader): Level | null {
  const text = cells.optionalText("level");
  if (text === "") return 0;
  const byNumber = LEVELS.find((level) => String(level) === text);
  if (byNumber !== undefined) return byNumber;
  const byName = LEVEL_NAMES.findIndex((name) => name.toLowerCase() === text.toLowerCase());
  if (byName >= 0) return LEVELS[byName + 1];
  cells.problems.push(`level '${text}' must be ${LEVEL_NAMES.join(", ")}, a number 0-5, or blank`);
  return null;
}

// ---- Prerequisites ---------------------------------------------------------

/**
 * Prerequisites (optional tab). Both courses must be on the Courses tab and
 * a course can't require itself. Then the good rows are checked for a loop,
 * which must be caught here: the prerequisite graph refuses to build with one.
 */
export function validatePrerequisites(rows: Row[], log: MessageLog, courses: Course[]): Prerequisite[] {
  const courseIds = new Set(courses.map((c) => c.id));
  const prerequisites = readRows("Prerequisites", rows, log, (cells): Prerequisite | null => {
    const course = readReference(cells, "course", courseIds, "Courses");
    const requires = readReference(cells, "requires", courseIds, "Courses");
    const type = cells.choice("type", ["prereq", "coreq"]);
    if (course === null || requires === null || type === null) return null;
    if (course === requires) {
      cells.problems.push(`${course} can't require itself`);
      return null;
    }
    return { course, requires, type };
  });
  reportLoop(prerequisites, log, courses);
  return prerequisites.map(({ value }) => value);
}

/**
 * Logs the first prerequisite loop, if any, on the loop's lowest row, naming
 * all its rows. Only the first: the admin sees any second loop after fixing
 * this one (PROJECT-CONTEXT, Known Issues).
 */
function reportLoop(prerequisites: FromRow<Prerequisite>[], log: MessageLog, courses: Course[]): void {
  // findCycle hands back the same row objects it was given, so this map
  // turns them back into spreadsheet rows.
  const rowOf = new Map(prerequisites.map(({ row, value }) => [value, row]));
  const loop = findCycle(courses, [...rowOf.keys()]);
  if (!loop) return;

  const loopRows = loop.rows.map((r) => mustGet(rowOf, r)).sort((a, b) => a - b);
  const prereqRows = loop.rows.filter((r) => r.type === "prereq");
  // One prereq row and the rest coreq rows: a coreq pair where one also
  // requires the other. PLAN.md gives this its own wording.
  const what =
    prereqRows.length === 1
      ? `${prereqRows[0].requires} is a corequisite of ${prereqRows[0].course}, but ${prereqRows[0].course} also requires it`
      : `${loop.path.join(" -> ")} is a loop`;
  log.errors.push({
    tab: "Prerequisites",
    row: loopRows[0],
    text: `${what} (${listRows(loopRows)}); one of these rows is wrong`,
  });
}

// ---- Tabs that refer to courses --------------------------------------------

/**
 * TakeTogether (optional tab): (group, course) rows gathered into groups,
 * in the order each group first appears. A course repeated in one group is
 * merged. A group needs at least two courses, unless one of its rows was
 * already reported: then it may only look small because that row was
 * dropped, and a second message would just repeat the first.
 */
export function validateTakeTogether(rows: Row[], log: MessageLog, courses: Course[]): TakeTogetherGroup[] {
  const courseIds = new Set(courses.map((c) => c.id));
  const groupsWithBadRows = new Set<string>();
  const memberships = readRows("TakeTogether", rows, log, (cells) => {
    const group = cells.text("group");
    const course = readReference(cells, "course", courseIds, "Courses");
    if (group === null || course === null) {
      if (group !== null) groupsWithBadRows.add(group);
      return null;
    }
    return { group, course };
  });

  // Group -> its first row (for messages) and its courses. A Map keeps
  // groups in first-seen order; a Set merges repeated courses.
  const groups = new Map<string, { row: number; members: Set<CourseId> }>();
  for (const { row, value } of memberships) {
    const found = groups.get(value.group);
    if (found) found.members.add(value.course);
    else groups.set(value.group, { row, members: new Set([value.course]) });
  }

  const result: TakeTogetherGroup[] = [];
  for (const [id, { row, members }] of groups) {
    if (members.size >= 2) {
      result.push({ id, courses: [...members] });
    } else if (!groupsWithBadRows.has(id)) {
      const only = [...members][0];
      log.errors.push({ tab: "TakeTogether", row, text: `group '${id}' has only one course (${only}); a group needs at least two` });
    }
  }
  return result;
}

/**
 * Rooms: unique ids, capacity at least 1, features lowercased (a room's
 * type is a feature too, e.g. "chem lab"), and every restrictedTo course on
 * the Courses tab. A blank restrictedTo means the room is open to any course.
 */
export function validateRooms(rows: Row[], log: MessageLog, courses: Course[]): Room[] {
  const courseIds = new Set(courses.map((c) => c.id));
  const rooms = readRows("Rooms", rows, log, (cells) => {
    const id = cells.text("id");
    const capacity = cells.wholeNumber("capacity", 1);
    const features = cells.list("features").map((feature) => feature.toLowerCase());
    const restrictedTo = cells.list("restrictedTo");
    for (const course of restrictedTo) {
      if (!courseIds.has(course)) cells.problems.push(`restrictedTo '${course}' is not on the Courses tab`);
    }
    if (id === null || capacity === null) return null;
    return { id, capacity, features, restrictedTo };
  });
  return withoutDuplicates("Rooms", rooms, log, (room) => room.id, (id) => `id '${id}'`);
}

/** [2, 3, 4] -> "rows 2, 3 and 4". Always two or more rows. */
function listRows(rows: number[]): string {
  return `rows ${rows.slice(0, -1).join(", ")} and ${rows[rows.length - 1]}`;
}

// ---- Shared readers ----------------------------------------------------------

/**
 * A required id that must name something on another tab, e.g. a course on
 * the Courses tab: "requires 'ENG 999' is not on the Courses tab".
 */
function readReference(cells: CellReader, column: string, known: Set<string>, tab: TabName): string | null {
  const id = cells.text(column);
  if (id === null) return null;
  if (!known.has(id)) {
    cells.problems.push(`${column} '${id}' is not on the ${tab} tab`);
    return null;
  }
  return id;
}

/** The `days`, `start` and `end` cells of a TimeSlots or Blackouts row. */
function readWeeklyTime(cells: CellReader): WeeklyTime | null {
  const days = readParsed(cells, "days", parseDays, "must use the day letters M T W R F S U (R is Thursday)");
  const start = readParsed(cells, "start", parseClock, "must be a 24-hour time like 09:00 or 13:30");
  const end = readParsed(cells, "end", parseClock, "must be a 24-hour time like 09:00 or 13:30");
  if (days === null || start === null || end === null) return null;
  if (end <= start) {
    cells.problems.push(`end '${cells.text("end")}' must be after start '${cells.text("start")}'`);
    return null;
  }
  return { days, start, end };
}

/**
 * A required cell run through `parse`. If parse can't read it, the problem
 * is "<column> '<text>' <expected>", e.g. "start '9am' must be a 24-hour time...".
 */
function readParsed<T>(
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
function withoutDuplicates<T>(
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

// ---- Helpers ---------------------------------------------------------------

/** The spreadsheet row of the row at `index`: the header is row 1, so data starts at 2. */
function rowNumber(index: number): number {
  return index + 2;
}

/** A plain object: not null, not a list. Used for both the workbook and each row. */
function isRow(value: unknown): value is Row {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
