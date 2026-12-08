import { mustGet } from "../util/maps.ts";
import { buildPrereqGraph, type PrereqGraph } from "../model/prereqGraph.ts";
import { weeklyTimesOverlap } from "../model/slotOverlap.ts";
import { takeTogetherPairs } from "../model/takeTogetherPairs.ts";
import type {
  ConflictGroup,
  CourseId,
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
  const graph = buildPrereqGraph(input.courses, input.prerequisites);
  return {
    input,
    sectionById: byId(input.sections),
    slotById: byId(input.timeSlots),
    roomById: byId(input.rooms),
    instructorById: byId(input.instructors),
    overlapping: overlappingSlots(input.timeSlots),
    conflictGroupsOf: conflictGroupsBySection(input),
    depthOf: graph.depth,
    pairWeight: pairWeights(input, graph),
    sectionCount: sectionCounts(input),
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

/**
 * Every course -> its penalized partners and their weights, both ways round.
 * takeTogetherPairs gives every pair once; only explicit and take-together
 * pairs have a weight above 0 (sequential and neutral pairs are free).
 */
function pairWeights(input: ValidInput, graph: PrereqGraph): Map<CourseId, Map<CourseId, number>> {
  const weights = new Map<CourseId, Map<CourseId, number>>(input.courses.map((c) => [c.id, new Map()]));
  for (const { a, b, weight } of takeTogetherPairs(input.courses, graph, input.takeTogether)) {
    if (weight === 0) continue;
    mustGet(weights, a).set(b, weight);
    mustGet(weights, b).set(a, weight);
  }
  return weights;
}

/** Every course -> its number of sections this term (0 if it isn't offered). */
function sectionCounts(input: ValidInput): Map<CourseId, number> {
  const counts = new Map<CourseId, number>(input.courses.map((c) => [c.id, 0]));
  for (const section of input.sections) counts.set(section.course, mustGet(counts, section.course) + 1);
  return counts;
}
