import type { Course, CourseId, Level, Prerequisite } from "./types.ts";

// ---- Coreq groups ----------------------------------------------------------

/**
 * Courses joined by coreq rows, grouped into graph nodes. Students take
 * coreqs in the same term, so a group acts as one course: it shares its
 * members' prerequisites, depth and component (see PLAN.md, Graph facts).
 *
 * A node is named after its first member in catalog order. A course with
 * no coreqs is a node of its own.
 */
export interface CoreqGroups {
  /** Every course -> the node it belongs to. */
  nodeOf: Map<CourseId, CourseId>;
  /** Every node -> its member courses, the node's own course first. */
  members: Map<CourseId, CourseId[]>;
}

export function groupCoreqs(courses: Course[], prerequisites: Prerequisite[]): CoreqGroups {
  const links = coreqLinks(prerequisites);
  const nodeOf = new Map<CourseId, CourseId>();
  const members = new Map<CourseId, CourseId[]>();

  // Catalog order: the first course reached in each group names the node.
  for (const course of courses) {
    if (nodeOf.has(course.id)) continue; // already in an earlier course's group
    const group = collectReachable(course.id, (id) => (links.get(id) ?? []).map((link) => link.to));
    for (const id of group) nodeOf.set(id, course.id);
    members.set(course.id, [...group]);
  }
  return { nodeOf, members };
}

/** One step across a coreq row: the course reached, and the row that links it. */
interface CoreqLink {
  to: CourseId;
  row: Prerequisite;
}

/** Each course's direct coreq links. A coreq row links both ways. */
function coreqLinks(prerequisites: Prerequisite[]): Map<CourseId, CoreqLink[]> {
  const links = new Map<CourseId, CoreqLink[]>();
  for (const row of prerequisites) {
    if (row.type !== "coreq") continue;
    addTo(links, row.course, { to: row.requires, row });
    addTo(links, row.requires, { to: row.course, row });
  }
  return links;
}

/** Everything reachable from `start` by repeatedly following `next`, `start` first. */
function collectReachable(start: CourseId, next: (id: CourseId) => CourseId[]): Set<CourseId> {
  const reached = new Set([start]);
  // A Set's for-of loop also visits items added during the loop, so this
  // keeps going until nothing new turns up (a breadth-first search).
  for (const id of reached) {
    for (const neighbor of next(id)) reached.add(neighbor);
  }
  return reached;
}

// ---- Cycles ----------------------------------------------------------------

/** A prerequisite loop, for validation to report. */
export interface PrereqCycle {
  /** Courses in loop order, ending where it began: ["A", "B", "A"]. */
  path: CourseId[];
  /** The Prerequisites rows that make the loop, in path order (coreq rows included). */
  rows: Prerequisite[];
}

/**
 * The first prerequisite loop found, or null if there is none. Works on
 * coreq nodes, so a coreq pair where one course also requires the other
 * shows up as a loop through that pair's coreq row.
 *
 * Depth-first search: follow "requires -> course" links, keeping the rows
 * on the current path. Reaching a node that is already on the path means
 * the rows since that node form a loop.
 */
export function findCycle(courses: Course[], prerequisites: Prerequisite[]): PrereqCycle | null {
  const { nodeOf } = groupCoreqs(courses, prerequisites);
  const node = (id: CourseId): CourseId => mustGet(nodeOf, id);

  // Each node -> the prereq rows leading out of it.
  const outgoing = new Map<CourseId, Prerequisite[]>();
  for (const row of prerequisites) {
    if (row.type === "prereq") addTo(outgoing, node(row.requires), row);
  }

  const finished = new Set<CourseId>(); // fully explored, no loop through it
  const onPath = new Map<CourseId, number>(); // node -> where its rows start in pathRows
  const pathRows: Prerequisite[] = [];

  const visit = (from: CourseId): Prerequisite[] | null => {
    onPath.set(from, pathRows.length);
    for (const row of outgoing.get(from) ?? []) {
      const to = node(row.course);
      if (finished.has(to)) continue;
      pathRows.push(row);
      const loopStart = onPath.get(to);
      if (loopStart !== undefined) return pathRows.slice(loopStart);
      const loop = visit(to);
      if (loop) return loop;
      pathRows.pop();
    }
    onPath.delete(from);
    finished.add(from);
    return null;
  };

  for (const course of courses) {
    const start = node(course.id);
    if (finished.has(start)) continue;
    const loop = visit(start);
    if (loop) return describeLoop(loop, coreqLinks(prerequisites));
  }
  return null;
}

/**
 * Turns the loop's prereq rows into a course path. Where one row ends on a
 * course and the next starts from its coreq partner, the coreq rows between
 * them are added so the path never skips a step.
 */
function describeLoop(loop: Prerequisite[], links: Map<CourseId, CoreqLink[]>): PrereqCycle {
  const path: CourseId[] = [loop[0].requires];
  const rows: Prerequisite[] = [];
  loop.forEach((row, i) => {
    rows.push(row);
    path.push(row.course);
    const nextRow = loop[(i + 1) % loop.length]; // the last row wraps to the first
    for (const step of coreqRoute(row.course, nextRow.requires, links)) {
      rows.push(step.row);
      path.push(step.to);
    }
  });
  return { path, rows };
}

/** The coreq steps from one course to another on the same node; [] if they are the same course. */
function coreqRoute(from: CourseId, to: CourseId, links: Map<CourseId, CoreqLink[]>): CoreqLink[] {
  // Same growing-loop search as collectReachable, remembering the route to each course.
  const routes = new Map<CourseId, CoreqLink[]>([[from, []]]);
  for (const [id, route] of routes) {
    for (const link of links.get(id) ?? []) {
      if (!routes.has(link.to)) routes.set(link.to, [...route, link]);
    }
  }
  return mustGet(routes, to); // courses on one node are always linked
}

// ---- Ancestors -------------------------------------------------------------

/**
 * Every course -> every course that must be taken in an EARLIER term before
 * it: its prerequisites, their prerequisites, and so on. Coreq partners
 * share a node, so they are never each other's ancestors.
 *
 * Assumes no prerequisite loops: run findCycle first (validation does).
 */
export function ancestorSets(
  courses: Course[],
  prerequisites: Prerequisite[],
): Map<CourseId, Set<CourseId>> {
  const { nodeOf, members } = groupCoreqs(courses, prerequisites);
  const parents = nodeParents(nodeOf, prerequisites);

  // Node -> its ancestor nodes. Saved once worked out, so a node reached by
  // several routes (a diamond) is only worked out once.
  const known = new Map<CourseId, Set<CourseId>>();
  const ancestorNodes = (node: CourseId): Set<CourseId> => {
    const saved = known.get(node);
    if (saved) return saved;
    const result = new Set<CourseId>();
    for (const parent of parents.get(node) ?? []) {
      result.add(parent);
      for (const ancestor of ancestorNodes(parent)) result.add(ancestor);
    }
    known.set(node, result);
    return result;
  };

  // Expand nodes back to courses: an ancestor node brings all its members.
  const ancestors = new Map<CourseId, Set<CourseId>>();
  for (const course of courses) {
    const found = new Set<CourseId>();
    for (const node of ancestorNodes(mustGet(nodeOf, course.id))) {
      for (const member of mustGet(members, node)) found.add(member);
    }
    ancestors.set(course.id, found);
  }
  return ancestors;
}

// ---- Depth -----------------------------------------------------------------

/**
 * Every course -> its depth: the length of the LONGEST prerequisite chain
 * leading to it, never less than the floor its level sets (PLAN.md):
 *
 *   depth(node) = max( highest floor among its members,
 *                      1 + deepest parent )
 *
 * Coreq partners share a node, so they always share a depth. Longest (not
 * shortest) is what makes redundant full-chain rows harmless.
 *
 * Assumes no prerequisite loops: run findCycle first (validation does).
 */
export function courseDepths(courses: Course[], prerequisites: Prerequisite[]): Map<CourseId, number> {
  const { nodeOf, members } = groupCoreqs(courses, prerequisites);
  const parents = nodeParents(nodeOf, prerequisites);
  const levelOf = new Map(courses.map((c) => [c.id, c.level]));

  // Saved once worked out, as in ancestorSets.
  const known = new Map<CourseId, number>();
  const nodeDepth = (node: CourseId): number => {
    const saved = known.get(node);
    if (saved !== undefined) return saved; // not `if (saved)`: 0 is a real depth
    const floors = mustGet(members, node).map((id) => depthFloor(mustGet(levelOf, id)));
    let depth = Math.max(...floors);
    for (const parent of parents.get(node) ?? []) {
      depth = Math.max(depth, 1 + nodeDepth(parent));
    }
    known.set(node, depth);
    return depth;
  };

  return new Map(courses.map((c) => [c.id, nodeDepth(mustGet(nodeOf, c.id))]));
}

/**
 * The lowest depth a course's level allows: max(level - 1, 0). Subtracting
 * 1 starts first-year and unlabeled courses both at 0. Any change to how
 * levels map to depth belongs here.
 */
function depthFloor(level: Level): number {
  return Math.max(level - 1, 0);
}

// ---- Components ------------------------------------------------------------

/**
 * Every course -> its component: the courses linked to it by prerequisites
 * in EITHER direction, directly or through others. Named after the
 * component's first course in catalog order. A course with no links (an
 * island) is a component of its own. Courses in different components never
 * compete for students, so their pairs are neutral (PLAN.md).
 */
export function courseComponents(courses: Course[], prerequisites: Prerequisite[]): Map<CourseId, CourseId> {
  const { nodeOf } = groupCoreqs(courses, prerequisites);

  // Node -> nodes it is linked to, ignoring direction.
  const neighbors = new Map<CourseId, CourseId[]>();
  for (const row of prerequisites) {
    if (row.type !== "prereq") continue;
    const child = mustGet(nodeOf, row.course);
    const parent = mustGet(nodeOf, row.requires);
    addTo(neighbors, child, parent);
    addTo(neighbors, parent, child);
  }

  // Catalog order again: the first course reached names the component.
  const componentOf = new Map<CourseId, CourseId>(); // node -> component
  for (const course of courses) {
    const node = mustGet(nodeOf, course.id);
    if (componentOf.has(node)) continue;
    for (const reached of collectReachable(node, (n) => neighbors.get(n) ?? [])) {
      componentOf.set(reached, course.id);
    }
  }
  return new Map(courses.map((c) => [c.id, mustGet(componentOf, mustGet(nodeOf, c.id))]));
}

// ---- Everything at once ----------------------------------------------------

/** All the prerequisite-graph facts take-together pairs need. */
export interface PrereqGraph {
  coreqs: CoreqGroups;
  /** Node -> the nodes it directly requires. Used to trace routes (prereqRoute). */
  parents: Map<CourseId, Set<CourseId>>;
  ancestors: Map<CourseId, Set<CourseId>>;
  depth: Map<CourseId, number>;
  component: Map<CourseId, CourseId>;
}

/**
 * Builds every graph fact for a validated catalog. Throws if there is a
 * prerequisite loop: validation must report loops (with findCycle) before
 * this runs, and without the check a loop would recurse forever.
 */
export function buildPrereqGraph(courses: Course[], prerequisites: Prerequisite[]): PrereqGraph {
  const loop = findCycle(courses, prerequisites);
  if (loop) throw new Error(`prereqGraph: prerequisite loop ${loop.path.join(" -> ")}`);
  const coreqs = groupCoreqs(courses, prerequisites);
  return {
    coreqs,
    parents: nodeParents(coreqs.nodeOf, prerequisites),
    ancestors: ancestorSets(courses, prerequisites),
    depth: courseDepths(courses, prerequisites),
    component: courseComponents(courses, prerequisites),
  };
}

// ---- Routes ----------------------------------------------------------------

/**
 * The courses between `from` and `to` on the LONGEST prerequisite route,
 * for reasons like "ENG 301 requires ENG 101 via ENG 201". [] if `from` is
 * a direct prerequisite; null if `from` is not an ancestor of `to` at all.
 *
 * Longest, as with depth, so full-chain and most-recent-only catalogs give
 * the same route: a full-chain shortcut row (301 requires 101) never wins.
 * Equally long routes are settled by course id, alphabetically, which also
 * does not depend on how the rows were written. A coreq node on the route
 * is named by its node id (its first course in catalog order).
 */
export function prereqRoute(graph: PrereqGraph, from: CourseId, to: CourseId): CourseId[] | null {
  if (!mustGet(graph.ancestors, to).has(from)) return null;
  const start = mustGet(graph.coreqs.nodeOf, from);

  // Node -> longest route from start to it, start first. Saved once worked
  // out, as in ancestorSets. Seeding start stops the search from going past it.
  const known = new Map<CourseId, CourseId[]>([[start, [start]]]);
  const longestTo = (node: CourseId): CourseId[] => {
    const saved = known.get(node);
    if (saved) return saved;
    let best: CourseId[] = [];
    // Only called on nodes below start, so the node always has parents.
    // Sorted so that, on a tie, the alphabetically first parent stays best.
    for (const parent of [...mustGet(graph.parents, node)].sort()) {
      const onRoute = parent === start || mustGet(graph.ancestors, parent).has(from);
      if (!onRoute) continue; // no route from start passes through this parent
      const route = longestTo(parent);
      if (route.length > best.length) best = route;
    }
    const result = [...best, node];
    known.set(node, result);
    return result;
  };

  // Drop the two ends: the caller already knows from and to.
  return longestTo(mustGet(graph.coreqs.nodeOf, to)).slice(1, -1);
}

// ---- Shared graph building -------------------------------------------------

/** Each node -> the nodes it directly requires (coreq rows are not edges). */
function nodeParents(
  nodeOf: Map<CourseId, CourseId>,
  prerequisites: Prerequisite[],
): Map<CourseId, Set<CourseId>> {
  const parents = new Map<CourseId, Set<CourseId>>();
  for (const row of prerequisites) {
    if (row.type !== "prereq") continue;
    const child = mustGet(nodeOf, row.course);
    const parent = mustGet(nodeOf, row.requires);
    const set = parents.get(child);
    if (set) set.add(parent);
    else parents.set(child, new Set([parent]));
  }
  return parents;
}

// ---- Helpers ---------------------------------------------------------------

/**
 * Map lookup for a key that must be there, given validated input. A miss
 * is a bug (e.g. a course that is not on the Courses tab got past
 * validation), so it fails loudly instead of carrying on with a guess.
 * Also used by takeTogetherPairs.ts, which looks up the same graph maps.
 */
export function mustGet<K, V>(map: Map<K, V>, key: K): V {
  const value = map.get(key);
  if (value === undefined) throw new Error(`unknown id "${String(key)}" (validation should have caught this)`);
  return value;
}

/** Appends to the list stored under `key`, starting the list if needed. */
function addTo<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}
