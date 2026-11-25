import { mustGet, type PrereqGraph } from "./prereqGraph.ts";
import type { CourseId, TakeTogetherGroup } from "./types.ts";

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
  const sameNode = mustGet(graph.coreqs.nodeOf, a) === mustGet(graph.coreqs.nodeOf, b);
  const sameGroup = groups.some((group) => group.courses.includes(a) && group.courses.includes(b));
  if (sameNode || sameGroup) return "explicit";

  // 2. One must be finished before the other starts: never in the same term.
  if (mustGet(graph.ancestors, a).has(b) || mustGet(graph.ancestors, b).has(a)) return "sequential";

  // 3. Linked by prerequisites, but neither requires the other.
  if (mustGet(graph.component, a) === mustGet(graph.component, b)) return "takeTogether";

  // 4. Nothing connects them.
  return "neutral";
}
