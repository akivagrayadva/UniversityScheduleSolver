import type {
  ConflictGroup,
  Course,
  Instructor,
  Priority,
  Section,
  Settings,
  SoftConstraintId,
  TimeSlot,
} from "../model/types.ts";
import { readGroups, readReference, readRows, withoutDuplicates, type MessageLog, type Row } from "./tabs.ts";

/**
 * The this-term tabs, which change every term (PLAN.md, Input): Sections,
 * ConflictGroups and Settings. They refer to the catalog, so each checker
 * takes the validated catalog lists it needs.
 */

/**
 * Sections: unique ids; the course must be on the Courses tab; enrollment
 * 0 or more; slotGroup must match some TimeSlots group (otherwise the
 * section could never be placed); required features lowercased to match
 * room features; an optional pinned instructor must be on the Instructors
 * tab. A pinned instructor need not be on Qualifications (PLAN.md: the pin
 * counts as qualified).
 */
export function validateSections(
  rows: Row[],
  log: MessageLog,
  courses: Course[],
  timeSlots: TimeSlot[],
  instructors: Instructor[],
): Section[] {
  const courseIds = new Set(courses.map((c) => c.id));
  const slotGroups = new Set(timeSlots.map((slot) => slot.group));
  const instructorIds = new Set(instructors.map((i) => i.id));

  const sections = readRows("Sections", rows, log, (cells): Section | null => {
    const id = cells.text("id");
    const course = readReference(cells, "course", courseIds, "Courses");
    const enrollment = cells.wholeNumber("enrollment", 0);
    const slotGroup = cells.text("slotGroup");
    if (slotGroup !== null && !slotGroups.has(slotGroup)) {
      cells.problems.push(
        `slotGroup '${slotGroup}' matches no group on the TimeSlots tab, so this section could never be placed`,
      );
    }
    const requiredFeatures = cells.list("requiredFeatures").map((feature) => feature.toLowerCase());
    const pinned = cells.optionalText("instructor");
    if (pinned !== "" && !instructorIds.has(pinned)) {
      cells.problems.push(`instructor '${pinned}' is not on the Instructors tab`);
    }
    if (id === null || course === null || enrollment === null || slotGroup === null) return null;
    const section = { id, course, enrollment, slotGroup, requiredFeatures };
    return pinned === "" ? section : { ...section, instructor: pinned };
  });
  return withoutDuplicates("Sections", sections, log, (section) => section.id, (id) => `id '${id}'`);
}

/**
 * ConflictGroups: (group, section) rows gathered into groups of two or
 * more sections that must not overlap, e.g. a lecture and its lab. The
 * rules are readGroups' (tabs.ts), shared with TakeTogether.
 */
export function validateConflictGroups(rows: Row[], log: MessageLog, sections: Section[]): ConflictGroup[] {
  const sectionIds = new Set(sections.map((s) => s.id));
  const groups = readGroups("ConflictGroups", rows, log, "section", sectionIds, "Sections");
  return groups.map(({ id, members }) => ({ id, sections: members }));
}

// ---- Settings --------------------------------------------------------------

/**
 * PLAN.md's priority for each soft constraint when the Settings tab leaves
 * it out: High for take-together overlap and blackout-avoid, Medium for
 * the rest. Typed as Settings, so the compiler insists on all six.
 */
export const DEFAULT_SETTINGS: Settings = {
  primeTime: "Medium",
  blackoutAvoid: "High",
  instructorPreference: "Medium",
  roomFit: "Medium",
  sectionSpread: "Medium",
  takeTogetherOverlap: "High",
};

/** Every soft constraint id, in DEFAULT_SETTINGS' order (also the order of messages). */
// Object.keys always says string[]; DEFAULT_SETTINGS has exactly these keys.
const SOFT_CONSTRAINTS = Object.keys(DEFAULT_SETTINGS) as SoftConstraintId[];
const PRIORITIES: readonly Priority[] = ["Off", "Low", "Medium", "High"];

/**
 * Settings: one row per soft constraint, giving its priority. Unknown
 * names and repeated rows are errors. A constraint with no row gets its
 * default and a note, so the Review step can show what was filled in;
 * one named on a row that was reported gets no note (that would cascade).
 */
export function validateSettings(rows: Row[], log: MessageLog): Settings {
  const mentioned = new Set<SoftConstraintId>(); // named on any row, good or bad
  const given = readRows("Settings", rows, log, (cells) => {
    const constraint = cells.choice("constraint", SOFT_CONSTRAINTS);
    const priority = cells.choice("priority", PRIORITIES);
    if (constraint !== null) mentioned.add(constraint);
    if (constraint === null || priority === null) return null;
    return { constraint, priority };
  });
  const unique = withoutDuplicates("Settings", given, log, (s) => s.constraint, (id) => `constraint '${id}'`);

  const settings: Settings = { ...DEFAULT_SETTINGS };
  for (const { constraint, priority } of unique) settings[constraint] = priority;
  for (const id of SOFT_CONSTRAINTS) {
    if (!mentioned.has(id)) log.notes.push({ tab: "Settings", text: `no row for ${id}; using ${DEFAULT_SETTINGS[id]}` });
  }
  return settings;
}
