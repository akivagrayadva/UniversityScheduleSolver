import type { ValidInput } from "../model/types.ts";
import { idsOnTab, readTabs, type InputMessage, type MessageLog } from "./tabs.ts";
import {
  validateBlackouts,
  validateCourses,
  validateInstructors,
  validatePrerequisites,
  validateQualifications,
  validateRooms,
  validateTakeTogether,
  validateTimeSlots,
} from "./validateCatalog.ts";
import { validateConflictGroups, validateSections, validateSettings } from "./validateTerm.ts";

/** What validation hands the Review step: every message, and the input if it is usable. */
export interface ValidationResult {
  /** Problems that block solving, in plain language with tab and row. */
  errors: InputMessage[];
  /** Things worth knowing that do not block solving (e.g. a default filled in). */
  notes: InputMessage[];
  /** The validated input, or null if there is any error. */
  input: ValidInput | null;
}

/**
 * The only way raw input (samples/*.json, or what the workbook reader
 * produces) becomes a ValidInput (PLAN.md, Input). Never throws: every
 * problem becomes a message.
 *
 * 1. The shape check (readTabs). If the workbook's structure is wrong,
 *    stop there: its rows would only give confusing messages.
 * 2. Every tab's checker, catalog first. All tabs are checked even after
 *    an error, so the admin sees every problem in one pass.
 * 3. The input, only if there were no errors.
 */
export function validateInput(raw: unknown): ValidationResult {
  const log: MessageLog = { errors: [], notes: [] };
  const tabs = readTabs(raw, log);
  if (!tabs) return { ...log, input: null };

  // Every id written on each tab that others refer to, even on rows dropped
  // for other problems, so one typo gives one message (PROJECT-CONTEXT,
  // Validation rules).
  const courseIds = idsOnTab(tabs.Courses);
  const instructorIds = idsOnTab(tabs.Instructors);
  const sectionIds = idsOnTab(tabs.Sections);
  const slotGroups = idsOnTab(tabs.TimeSlots, "group");

  // PLAN.md's tab order, except TimeSlots runs before Instructors, whose
  // slot lists are matched against the validated slots.
  const courses = validateCourses(tabs.Courses, log);
  const prerequisites = validatePrerequisites(tabs.Prerequisites, log, courseIds, courses);
  const takeTogether = validateTakeTogether(tabs.TakeTogether, log, courseIds);
  const timeSlots = validateTimeSlots(tabs.TimeSlots, log);
  const qualifications = validateQualifications(tabs.Qualifications, log, instructorIds, courseIds);
  const instructors = validateInstructors(tabs.Instructors, log, timeSlots);
  const rooms = validateRooms(tabs.Rooms, log, courseIds);
  const blackouts = validateBlackouts(tabs.Blackouts, log);
  const sections = validateSections(tabs.Sections, log, courseIds, slotGroups, instructorIds);
  const conflictGroups = validateConflictGroups(tabs.ConflictGroups, log, sectionIds);
  const settings = validateSettings(tabs.Settings, log);

  if (log.errors.length > 0) return { ...log, input: null };
  return {
    ...log,
    input: {
      courses,
      prerequisites,
      takeTogether,
      qualifications,
      instructors,
      rooms,
      timeSlots,
      blackouts,
      sections,
      conflictGroups,
      settings,
    },
  };
}
