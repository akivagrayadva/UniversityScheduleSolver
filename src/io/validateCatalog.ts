import { findCycle, mustGet } from "../model/prereqGraph.ts";
import { formatWeeklyTime, parseClock, parseDays, parseSlotRef } from "../model/weeklyTime.ts";
import type {
  Blackout,
  Course,
  CourseId,
  Instructor,
  Level,
  Prerequisite,
  Qualification,
  Room,
  TakeTogetherGroup,
  TimeSlot,
  TimeSlotId,
  WeeklyTime,
} from "../model/types.ts";
import type { CellReader } from "./cells.ts";
import {
  readParsed,
  readReference,
  readRows,
  withoutDuplicates,
  type FromRow,
  type MessageLog,
  type Row,
} from "./tabs.ts";

/**
 * The catalog tabs, reused from term to term (PLAN.md, Input): Courses,
 * Prerequisites, TakeTogether, Qualifications, Instructors, Rooms,
 * TimeSlots and Blackouts. One checker per tab, each turning raw rows into
 * validated values and logging a plain-language message for every problem.
 */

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

// ---- Instructors and who can teach what ------------------------------------

/**
 * Instructors: unique ids, a name, maxSections of 0 or more (0 = teaching
 * nothing this term), and two slot lists checked against the TimeSlots tab
 * (see readSlotList). A slot can't be both unavailable and preferred.
 */
export function validateInstructors(rows: Row[], log: MessageLog, timeSlots: TimeSlot[]): Instructor[] {
  const instructors = readRows("Instructors", rows, log, (cells) => {
    const id = cells.text("id");
    const name = cells.text("name");
    const maxSections = cells.wholeNumber("maxSections", 0);
    const unavailableSlots = readSlotList(cells, "unavailableSlots", timeSlots);
    const preferredSlots = readSlotList(cells, "preferredSlots", timeSlots);
    for (const slot of unavailableSlots) {
      if (preferredSlots.includes(slot)) {
        cells.problems.push(`slot ${slot} is in both unavailableSlots and preferredSlots`);
      }
    }
    if (id === null || name === null || maxSections === null) return null;
    return { id, name, maxSections, unavailableSlots, preferredSlots };
  });
  return withoutDuplicates("Instructors", instructors, log, (instructor) => instructor.id, (id) => `id '${id}'`);
}

/**
 * Qualifications: who can teach what. The instructor must be on the
 * Instructors tab and the course on the Courses tab. An exact repeated row
 * adds nothing, so it is merged without a message.
 */
export function validateQualifications(
  rows: Row[],
  log: MessageLog,
  instructors: Instructor[],
  courses: Course[],
): Qualification[] {
  const instructorIds = new Set(instructors.map((i) => i.id));
  const courseIds = new Set(courses.map((c) => c.id));
  const qualifications = readRows("Qualifications", rows, log, (cells) => {
    const instructor = readReference(cells, "instructor", instructorIds, "Instructors");
    const course = readReference(cells, "course", courseIds, "Courses");
    if (instructor === null || course === null) return null;
    return { instructor, course };
  });

  const seen = new Set<string>();
  const result: Qualification[] = [];
  for (const { value } of qualifications) {
    const key = `${value.instructor}\n${value.course}`; // ids never contain a newline
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(value);
  }
  return result;
}

/** [2, 3, 4] -> "rows 2, 3 and 4". Always two or more rows. */
function listRows(rows: number[]): string {
  return `rows ${rows.slice(0, -1).join(", ")} and ${rows[rows.length - 1]}`;
}

// ---- Time readers ------------------------------------------------------------

/**
 * A comma list of slots, e.g. "MWF 09:00, TR 13:30-14:45", as slot ids.
 * The full form must match a slot exactly. The short form (no end) must
 * match exactly one slot with those days and start; if several share them,
 * the admin is asked for the full time (PLAN.md, Input notes). A slot
 * listed twice is kept once.
 */
function readSlotList(cells: CellReader, column: string, timeSlots: TimeSlot[]): TimeSlotId[] {
  const ids = new Set<TimeSlotId>();
  for (const text of cells.list(column)) {
    const ref = parseSlotRef(text);
    if (ref === null) {
      cells.problems.push(`${column} '${text}' must be a slot like MWF 09:00 or MWF 09:00-09:50`);
      continue;
    }
    // Days are always in week order (parseDays), so joining them compares fairly.
    const matches = timeSlots.filter(
      (slot) =>
        slot.days.join("") === ref.days.join("") &&
        slot.start === ref.start &&
        (ref.end === undefined || slot.end === ref.end),
    );
    if (matches.length === 0) {
      cells.problems.push(`${column} '${text}' is not on the TimeSlots tab`);
    } else if (matches.length > 1) {
      const candidates = matches.map((slot) => slot.id).join(", ");
      cells.problems.push(`${column} '${text}' matches more than one slot (${candidates}); write the full time`);
    } else {
      ids.add(matches[0].id);
    }
  }
  return [...ids];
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
