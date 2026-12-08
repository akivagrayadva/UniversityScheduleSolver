import { mustGet } from "../util/maps.ts";
import { buildPrereqGraph } from "../model/prereqGraph.ts";
import { weeklyTimesOverlap } from "../model/slotOverlap.ts";
import type {
  ConflictGroup,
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
    overlapping: overlappingSlots(input.timeSlots),
    conflictGroupsOf: conflictGroupsBySection(input),
    depthOf: buildPrereqGraph(input.courses, input.prerequisites).depth,
  };
}

/** Items -> a Map from each item's id to the item. Ids are unique after validation. */
function byId<T extends { id: string }>(items: T[]): Map<string, T> {
  return new Map(items.map((item) => [item.id, item]));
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
