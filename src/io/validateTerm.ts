import type { ConflictGroup, Course, Instructor, Section, TimeSlot } from "../model/types.ts";
import { readGroups, readReference, readRows, withoutDuplicates, type MessageLog, type Row } from "./tabs.ts";

/**
 * The this-term tabs, which change every term (PLAN.md, Input): Sections
 * and ConflictGroups. (Settings arrives with the validateInput entry point.)
 * They refer to the catalog, so each checker takes the validated catalog
 * lists it needs.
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
