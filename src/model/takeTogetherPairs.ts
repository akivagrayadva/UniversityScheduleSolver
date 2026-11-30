import { mustGet } from "../util/maps.ts";
import { prereqRoute, type PrereqGraph } from "./prereqGraph.ts";
import type { Course, CourseId, TakeTogetherGroup } from "./types.ts";

// ---- Classification --------------------------------------------------------

/**
 * How two courses relate for take-together spread (PLAN.md, Pair
 * classification). Only explicit and takeTogether pairs cost anything when
 * their sections overlap.
 */
export type PairClass = "explicit" | "sequential" | "takeTogether" | "neutral";

/**
 * The class of the pair (a, b), checking PLAN's table top to bottom; the
 * first rule that matches wins. Order does not matter: (a, b) and (b, a)
 * get the same class. `a` and `b` must be different courses, both in the
 * catalog the graph was built from (throws otherwise: a bug, not bad input).
 *
 * Works from ancestor sets and components only, never from which
 * prerequisites are listed directly, so both prerequisite styles agree.
 */
export function classifyPair(
  graph: PrereqGraph,
  groups: TakeTogetherGroup[],
  a: CourseId,
  b: CourseId,
): PairClass {
  // 1. The admin said so: coreqs (same node) or a shared TakeTogether group.
  if (areCoreqs(graph, a, b) || sharedGroup(groups, a, b)) return "explicit";

  // 2. One must be finished before the other starts: never in the same term.
  if (mustGet(graph.ancestors, a).has(b) || mustGet(graph.ancestors, b).has(a)) return "sequential";

  // 3. Linked by prerequisites, but neither requires the other.
  if (mustGet(graph.component, a) === mustGet(graph.component, b)) return "takeTogether";

  // 4. Nothing connects them.
  return "neutral";
}

/** True if a and b sit on one coreq node (directly linked or through a coreq chain). */
function areCoreqs(graph: PrereqGraph, a: CourseId, b: CourseId): boolean {
  return mustGet(graph.coreqs.nodeOf, a) === mustGet(graph.coreqs.nodeOf, b);
}

/** The first TakeTogether group listing both a and b, if any. */
function sharedGroup(groups: TakeTogetherGroup[], a: CourseId, b: CourseId): TakeTogetherGroup | undefined {
  return groups.find((group) => group.courses.includes(a) && group.courses.includes(b));
}

// ---- Weight ----------------------------------------------------------------

/**
 * How much it costs when the pair's sections overlap, before the Settings
 * priority is applied (PLAN.md, Pair weight):
 *
 *   weight = 2^(-gap) * (1 + max(depth(a), depth(b))),  gap = |depth(a) - depth(b)|
 *
 * 2^(-gap) is closeness: each level apart halves the weight. 1 + max depth
 * is seniority: conflicts for advanced students cost more. Explicit pairs
 * treat the gap as 0, since the admin already said they are taken together.
 * Sequential and neutral pairs are free to overlap: weight 0.
 *
 * `pairClass` must be classifyPair's answer for (a, b).
 */
export function pairWeight(graph: PrereqGraph, pairClass: PairClass, a: CourseId, b: CourseId): number {
  if (pairClass === "sequential" || pairClass === "neutral") return 0;
  const depthA = mustGet(graph.depth, a);
  const depthB = mustGet(graph.depth, b);
  const gap = pairClass === "explicit" ? 0 : Math.abs(depthA - depthB);
  return 2 ** -gap * (1 + Math.max(depthA, depthB));
}

// ---- Reason ----------------------------------------------------------------

/**
 * Why the pair has its class, in plain language for the Review step, e.g.
 * "ENG 302 requires ENG 101 via ENG 201, ENG 301". Only the "why": the
 * class and weight are separate fields, and the UI puts the line together.
 *
 * `pairClass` must be classifyPair's answer for (a, b); a mismatch throws
 * (a bug, not bad input).
 */
export function pairReason(
  graph: PrereqGraph,
  groups: TakeTogetherGroup[],
  pairClass: PairClass,
  a: CourseId,
  b: CourseId,
): string {
  switch (pairClass) {
    case "explicit": {
      // Coreqs first: classifyPair accepts either, and the coreq is the stronger tie.
      if (areCoreqs(graph, a, b)) return `${a} and ${b} are corequisites`;
      const group = sharedGroup(groups, a, b);
      if (!group) throw new Error(`pairReason: ${a} and ${b} are not explicit`);
      return `listed together in TakeTogether group "${group.id}"`;
    }
    case "sequential": {
      // Name the later course first, whichever order the pair came in.
      const [earlier, later] = mustGet(graph.ancestors, b).has(a) ? [a, b] : [b, a];
      const via = prereqRoute(graph, earlier, later);
      if (!via) throw new Error(`pairReason: ${a} and ${b} are not sequential`);
      const route = via.length > 0 ? ` via ${via.join(", ")}` : "";
      return `${later} requires ${earlier}${route}`;
    }
    case "takeTogether": {
      const depthA = mustGet(graph.depth, a);
      const depthB = mustGet(graph.depth, b);
      const depths = depthA === depthB ? `both depth ${depthA}` : `depths ${depthA} and ${depthB}`;
      return `neither requires the other; ${depths}`;
    }
    case "neutral":
      return "no prerequisite links between them";
  }
}

// ---- Every pair ------------------------------------------------------------

/** One pair of courses with everything the Review step and the cost need. */
export interface CoursePair {
  /** Earlier in catalog order. */
  a: CourseId;
  b: CourseId;
  class: PairClass;
  /** 0 unless class is explicit or takeTogether. */
  weight: number;
  reason: string;
}

/**
 * Every pair of different courses, once each, in catalog order: (1st, 2nd),
 * (1st, 3rd), ... (2nd, 3rd), ... Neutral and sequential pairs are included
 * so the Review step can show them; the cost only uses pairs with weight.
 */
export function takeTogetherPairs(
  courses: Course[],
  graph: PrereqGraph,
  groups: TakeTogetherGroup[],
): CoursePair[] {
  const pairs: CoursePair[] = [];
  courses.forEach(({ id: a }, i) => {
    for (const { id: b } of courses.slice(i + 1)) {
      const pairClass = classifyPair(graph, groups, a, b);
      pairs.push({
        a,
        b,
        class: pairClass,
        weight: pairWeight(graph, pairClass, a, b),
        reason: pairReason(graph, groups, pairClass, a, b),
      });
    }
  });
  return pairs;
}
