import { mustGet } from "../util/maps.ts";
import { buildPrereqGraph } from "../model/prereqGraph.ts";
import { weeklyTimesOverlap } from "../model/slotOverlap.ts";
import type {
  Blackout,
  ConflictGroup,
  CourseId,
  InstructorId,
  Problem,
  SectionId,
  TimeSlot,
  TimeSlotId,
  ValidInput,
} from "../model/types.ts";

/**
 * Validated input -> the CSP problem the constraints work on (see Problem
 * in types.ts). Takes a ValidInput, so it can't fail: validation has
 * already made sure every id resolves and that the prerequisites have no
 * loop (buildPrereqGraph throws on one, as a bug alarm). Run validateInput
 * first.
 */
export function buildProblem(input: ValidInput): Problem {
  return {
    input,
    sectionById: byId(input.sections),
    slotById: byId(input.timeSlots),
    roomById: byId(input.rooms),
    instructorById: byId(input.instructors),
    qualified: qualifiedInstructors(input),
    blockedBy: blockedSlots(input.timeSlots, input.blackouts),
    overlapping: overlappingSlots(input.timeSlots),
    conflictGroupsOf: conflictGroupsBySection(input),
    depthOf: buildPrereqGraph(input.courses, input.prerequisites).depth,
  };
}

/** Items -> a Map from each item's id to the item. Ids are unique after validation. */
function byId<T extends { id: string }>(items: T[]): Map<string, T> {
  return new Map(items.map((item) => [item.id, item]));
}

/** Every course -> the instructors qualified for it (possibly none). */
function qualifiedInstructors(input: ValidInput): Map<CourseId, Set<InstructorId>> {
  const qualified = new Map<CourseId, Set<InstructorId>>(input.courses.map((c) => [c.id, new Set()]));
  for (const { instructor, course } of input.qualifications) mustGet(qualified, course).add(instructor);
  return qualified;
}

/**
 * Slot -> the first Never blackout (in Blackouts tab order) that it
 * touches. Avoid blackouts are a soft cost, not a block, so they are left
 * out. Slots that touch no Never blackout are absent.
 */
function blockedSlots(timeSlots: TimeSlot[], blackouts: Blackout[]): Map<TimeSlotId, Blackout> {
  const never = blackouts.filter((blackout) => blackout.rule === "Never");
  const blocked = new Map<TimeSlotId, Blackout>();
  for (const slot of timeSlots) {
    const blackout = never.find((b) => weeklyTimesOverlap(slot, b));
    if (blackout) blocked.set(slot.id, blackout);
  }
  return blocked;
}

/**
 * Every slot -> every slot that overlaps it, itself included. Compares
 * every pair once per direction; a department has tens of slots, so that is cheap.
 */
function overlappingSlots(timeSlots: TimeSlot[]): Map<TimeSlotId, Set<TimeSlotId>> {
  return new Map(
    timeSlots.map((a) => [a.id, new Set(timeSlots.filter((b) => weeklyTimesOverlap(a, b)).map((b) => b.id))]),
  );
}

/** Every section -> the conflict groups that list it (possibly none). */
function conflictGroupsBySection(input: ValidInput): Map<SectionId, ConflictGroup[]> {
  const groupsOf = new Map<SectionId, ConflictGroup[]>(input.sections.map((s) => [s.id, []]));
  for (const group of input.conflictGroups) {
    for (const section of group.sections) mustGet(groupsOf, section).push(group);
  }
  return groupsOf;
}
