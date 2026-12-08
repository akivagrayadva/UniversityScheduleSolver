import { describe, expect, it } from "vitest";
import {
  ancestorSets,
  buildPrereqGraph,
  courseComponents,
  courseDepths,
  findCycle,
  groupCoreqs,
  prereqRoute,
} from "./prereqGraph.ts";
import type { CourseId } from "./types.ts";
import {
  bchmCourses,
  bchmRows,
  coreq,
  course,
  eng,
  engCourses,
  engFullChain,
  engMostRecent,
  prereq,
} from "../testing/catalog.ts";

describe("groupCoreqs", () => {
  it("makes every course its own node when there are no coreqs", () => {
    const courses = [course("A"), course("B")];
    const { nodeOf, members } = groupCoreqs(courses, [prereq("B", "A")]);
    expect(nodeOf).toEqual(new Map([["A", "A"], ["B", "B"]]));
    expect(members).toEqual(new Map([["A", ["A"]], ["B", ["B"]]]));
  });

  it("puts coreqs on one node, named after the first in catalog order", () => {
    const { nodeOf, members } = groupCoreqs(bchmCourses, bchmRows);
    expect(nodeOf.get("BCHM 101")).toBe("BCHM 101");
    expect(nodeOf.get("BCHM 102")).toBe("BCHM 101");
    expect(members.get("BCHM 101")).toEqual(["BCHM 101", "BCHM 102"]);
    expect(members.has("BCHM 102")).toBe(false);
  });

  it("leaves prereq-only courses on their own nodes", () => {
    const { nodeOf } = groupCoreqs(bchmCourses, bchmRows);
    expect(nodeOf.get("BIO 101")).toBe("BIO 101");
    expect(nodeOf.get("CHEM 101")).toBe("CHEM 101");
  });

  it("ignores which way round a coreq row is written", () => {
    const flipped = [coreq("BCHM 102", "BCHM 101")];
    expect(groupCoreqs(bchmCourses, flipped)).toEqual(groupCoreqs(bchmCourses, bchmRows.slice(2)));
  });

  it("follows chains: A~B and B~C put all three on one node", () => {
    const courses = [course("A"), course("B"), course("C"), course("D")];
    const { nodeOf, members } = groupCoreqs(courses, [coreq("A", "B"), coreq("C", "B")]);
    expect([nodeOf.get("A"), nodeOf.get("B"), nodeOf.get("C")]).toEqual(["A", "A", "A"]);
    expect(members.get("A")?.toSorted()).toEqual(["A", "B", "C"]);
    expect(nodeOf.get("D")).toBe("D");
  });
});

describe("findCycle", () => {
  const abc = ["A", "B", "C"].map((id) => course(id));

  it("finds nothing in a plain chain", () => {
    expect(findCycle(abc, [prereq("B", "A"), prereq("C", "B")])).toBeNull();
  });

  it("finds nothing in a diamond (two routes to the same course)", () => {
    const courses = ["A", "B", "C", "D"].map((id) => course(id));
    const rows = [prereq("B", "A"), prereq("C", "A"), prereq("D", "B"), prereq("D", "C")];
    expect(findCycle(courses, rows)).toBeNull();
  });

  it("does not treat a coreq pair by itself as a loop", () => {
    expect(findCycle(abc, [coreq("A", "B")])).toBeNull();
  });

  it("reports a two-course loop as a path and the rows behind it", () => {
    const rows = [prereq("B", "A"), prereq("A", "B")];
    expect(findCycle(abc, rows)).toEqual({ path: ["A", "B", "A"], rows });
  });

  it("reports only the loop, not the courses leading into it", () => {
    const courses = ["X", "A", "B", "C"].map((id) => course(id));
    const loop = [prereq("B", "A"), prereq("C", "B"), prereq("A", "C")];
    expect(findCycle(courses, [prereq("A", "X"), ...loop])).toEqual({
      path: ["A", "B", "C", "A"],
      rows: loop,
    });
  });

  it("catches a coreq pair where one also requires the other (PLAN.md)", () => {
    const together = coreq("BCHM 101", "BCHM 102");
    const requires = prereq("BCHM 102", "BCHM 101");
    expect(findCycle(bchmCourses, [together, requires])).toEqual({
      path: ["BCHM 101", "BCHM 102", "BCHM 101"],
      rows: [requires, together],
    });
  });

  it("follows a loop through a coreq link", () => {
    const together = coreq("A", "B");
    const cNeedsB = prereq("C", "B");
    const aNeedsC = prereq("A", "C");
    expect(findCycle(abc, [together, cNeedsB, aNeedsC])).toEqual({
      path: ["B", "C", "A", "B"],
      rows: [cNeedsB, aNeedsC, together],
    });
  });

  it("walks every coreq row when the loop crosses a coreq chain", () => {
    const courses = ["A", "B", "C", "D"].map((id) => course(id));
    const ab = coreq("A", "B");
    const bc = coreq("B", "C");
    const dNeedsC = prereq("D", "C");
    const aNeedsD = prereq("A", "D");
    expect(findCycle(courses, [ab, bc, dNeedsC, aNeedsD])).toEqual({
      path: ["C", "D", "A", "B", "C"],
      rows: [dNeedsC, aNeedsD, ab, bc],
    });
  });
});

describe("ancestorSets", () => {
  /** The Ancestor set column of the oracle's Graph facts table. */
  const engAncestors = new Map(
    Object.entries({
      101: [], 110: [], 150: [101], 201: [101],
      202: [101, 201], 301: [101, 201], 350: [101, 201],
      302: [101, 201, 301], 401: [101, 201, 301],
    }).map(([c, ancestors]) => [eng(Number(c)), new Set(ancestors.map(eng))]),
  );

  it("matches the oracle from most-recent-only prerequisites", () => {
    expect(ancestorSets(engCourses, engMostRecent)).toEqual(engAncestors);
  });

  it("matches the oracle from full-chain prerequisites", () => {
    expect(ancestorSets(engCourses, engFullChain)).toEqual(engAncestors);
  });

  it("counts every route into a diamond once", () => {
    const courses = ["A", "B", "C", "D"].map((id) => course(id));
    const rows = [prereq("B", "A"), prereq("C", "A"), prereq("D", "B"), prereq("D", "C")];
    expect(ancestorSets(courses, rows).get("D")).toEqual(new Set(["A", "B", "C"]));
  });

  it("fails loudly on a course missing from the catalog (validation's job to catch)", () => {
    const courses = [course("A"), course("B")];
    expect(() => ancestorSets(courses, [prereq("B", "Z")])).toThrow('unknown id "Z"');
  });

  describe("coreqs (PLAN.md biochem example)", () => {
    const courses = [...bchmCourses, course("BCHM 201")];
    const rows = [...bchmRows, prereq("BCHM 201", "BCHM 102")];
    const ancestors = ancestorSets(courses, rows);

    it("gives both coreqs the union of their prerequisites", () => {
      expect(ancestors.get("BCHM 101")).toEqual(new Set(["BIO 101", "CHEM 101"]));
      expect(ancestors.get("BCHM 102")).toEqual(new Set(["BIO 101", "CHEM 101"]));
    });

    it("passes the whole coreq pair down to later courses", () => {
      expect(ancestors.get("BCHM 201")).toEqual(
        new Set(["BIO 101", "CHEM 101", "BCHM 101", "BCHM 102"]),
      );
    });
  });
});

describe("courseDepths", () => {
  /** Course number -> depth, as a Map keyed by full course id. */
  const depthMap = (byNumber: Record<number, number>): Map<CourseId, number> =>
    new Map(Object.entries(byNumber).map(([n, depth]) => [eng(Number(n)), depth]));

  /** The Depth column of the oracle's Graph facts table. */
  const engDepths = depthMap({
    101: 0, 110: 0, 150: 1, 201: 1, 202: 2, 301: 2, 302: 3, 350: 2, 401: 3,
  });

  it("matches the oracle from most-recent-only prerequisites", () => {
    expect(courseDepths(engCourses, engMostRecent)).toEqual(engDepths);
  });

  it("matches the oracle from full-chain prerequisites", () => {
    expect(courseDepths(engCourses, engFullChain)).toEqual(engDepths);
  });

  describe("level floor (eng-pathway.md check 6: ENG 201 is Junior)", () => {
    const juniorCourses = engCourses.map((c) => (c.id === eng(201) ? course(c.id, 3) : c));
    const expected = depthMap({
      101: 0, 110: 0, 150: 1, 201: 2, 202: 3, 301: 3, 302: 4, 350: 3, 401: 4,
    });

    it("raises ENG 201 and everything after it, from most-recent-only", () => {
      expect(courseDepths(juniorCourses, engMostRecent)).toEqual(expected);
    });

    it("raises ENG 201 and everything after it, from full-chain", () => {
      expect(courseDepths(juniorCourses, engFullChain)).toEqual(expected);
    });
  });

  it("starts unlabeled and first-year courses at 0, graduate at 4", () => {
    const courses = [course("NONE", 0), course("FRESH", 1), course("SOPH", 2), course("GRAD", 5)];
    expect(courseDepths(courses, [])).toEqual(
      new Map([["NONE", 0], ["FRESH", 0], ["SOPH", 1], ["GRAD", 4]]),
    );
  });

  it("uses the longest chain, not the shortest", () => {
    const courses = ["A", "B", "C"].map((id) => course(id));
    // C needs A directly AND via B: the longer route (A -> B -> C) sets the depth.
    const depths = courseDepths(courses, [prereq("B", "A"), prereq("C", "B"), prereq("C", "A")]);
    expect(depths.get("C")).toBe(2);
  });

  describe("coreqs (PLAN.md biochem example)", () => {
    const rows = [...bchmRows, prereq("BCHM 201", "BCHM 102")];

    it("gives a coreq pair one depth and passes it down", () => {
      const depths = courseDepths([...bchmCourses, course("BCHM 201")], rows);
      expect([depths.get("BCHM 101"), depths.get("BCHM 102"), depths.get("BCHM 201")]).toEqual([1, 1, 2]);
    });

    it("lifts the whole pair to the highest floor among its members", () => {
      const courses = [...bchmCourses.filter((c) => c.id !== "BCHM 102"), course("BCHM 102", 4), course("BCHM 201")];
      const depths = courseDepths(courses, rows);
      expect([depths.get("BCHM 101"), depths.get("BCHM 102"), depths.get("BCHM 201")]).toEqual([3, 3, 4]);
    });
  });
});

describe("courseComponents", () => {
  /** The oracle's Component column: "main" is named after ENG 101, its first course. */
  const engComponents = new Map(
    engCourses.map((c) => [c.id, c.id === eng(110) ? eng(110) : eng(101)]),
  );

  it("matches the oracle from most-recent-only prerequisites", () => {
    expect(courseComponents(engCourses, engMostRecent)).toEqual(engComponents);
  });

  it("matches the oracle from full-chain prerequisites", () => {
    expect(courseComponents(engCourses, engFullChain)).toEqual(engComponents);
  });

  it("joins courses through a shared later course, not just a shared prerequisite", () => {
    // MATH 151 and PHYS 101 are both required by PHYS 201: one component.
    const courses = ["MATH 151", "PHYS 101", "PHYS 201", "ART 100"].map((id) => course(id));
    const rows = [prereq("PHYS 201", "MATH 151"), prereq("PHYS 201", "PHYS 101")];
    expect(courseComponents(courses, rows)).toEqual(
      new Map([["MATH 151", "MATH 151"], ["PHYS 101", "MATH 151"], ["PHYS 201", "MATH 151"], ["ART 100", "ART 100"]]),
    );
  });

  it("joins two prerequisite trees through a coreq pair", () => {
    // BIO 101 and CHEM 101 are only connected because BCHM 101 and 102 are coreqs.
    const components = courseComponents(bchmCourses, bchmRows);
    expect(new Set(components.values())).toEqual(new Set(["BIO 101"]));
  });
});

describe("buildPrereqGraph", () => {
  it("bundles the coreq groups, parents, ancestors, depths and components", () => {
    expect(buildPrereqGraph(bchmCourses, bchmRows)).toEqual({
      coreqs: groupCoreqs(bchmCourses, bchmRows),
      // Node-level: the BCHM pair is one node, named BCHM 101, needing both.
      parents: new Map([["BCHM 101", new Set(["BIO 101", "CHEM 101"])]]),
      ancestors: ancestorSets(bchmCourses, bchmRows),
      depth: courseDepths(bchmCourses, bchmRows),
      component: courseComponents(bchmCourses, bchmRows),
    });
  });

  it("refuses a prerequisite loop instead of recursing forever (validation's job)", () => {
    const courses = [course("A"), course("B")];
    expect(() => buildPrereqGraph(courses, [prereq("B", "A"), prereq("A", "B")])).toThrow(
      "prerequisite loop A -> B -> A",
    );
  });
});

describe("prereqRoute", () => {
  const styles = [
    ["most-recent-only", buildPrereqGraph(engCourses, engMostRecent)],
    ["full-chain", buildPrereqGraph(engCourses, engFullChain)],
  ] as const;

  describe.each(styles)("ENG pathway, %s", (_style, graph) => {
    it("names the course in between: ENG 301 requires ENG 101 via ENG 201", () => {
      expect(prereqRoute(graph, eng(101), eng(301))).toEqual([eng(201)]);
    });

    it("names every course in between, in order", () => {
      expect(prereqRoute(graph, eng(101), eng(302))).toEqual([eng(201), eng(301)]);
    });

    it("gives an empty route for a direct prerequisite", () => {
      expect(prereqRoute(graph, eng(201), eng(202))).toEqual([]);
    });

    it("gives null when the first course is not an ancestor of the second", () => {
      expect(prereqRoute(graph, eng(202), eng(301))).toBeNull(); // siblings
      expect(prereqRoute(graph, eng(301), eng(101))).toBeNull(); // wrong way round
      expect(prereqRoute(graph, eng(101), eng(101))).toBeNull(); // same course
    });
  });

  it("takes the longest route, not a direct shortcut", () => {
    const courses = ["A", "B", "C"].map((id) => course(id));
    const graph = buildPrereqGraph(courses, [prereq("B", "A"), prereq("C", "B"), prereq("C", "A")]);
    expect(prereqRoute(graph, "A", "C")).toEqual(["B"]);
  });

  it("breaks a tie between equally long routes alphabetically, whatever the row order", () => {
    const courses = ["A", "B", "C", "D"].map((id) => course(id));
    const viaB = [prereq("B", "A"), prereq("D", "B")];
    const viaC = [prereq("C", "A"), prereq("D", "C")];
    expect(prereqRoute(buildPrereqGraph(courses, [...viaB, ...viaC]), "A", "D")).toEqual(["B"]);
    expect(prereqRoute(buildPrereqGraph(courses, [...viaC, ...viaB]), "A", "D")).toEqual(["B"]);
  });

  describe("coreqs (PLAN.md biochem example)", () => {
    const graph = buildPrereqGraph(
      [...bchmCourses, course("BCHM 201")],
      [...bchmRows, prereq("BCHM 201", "BCHM 102")],
    );

    it("names a coreq node by its first course", () => {
      expect(prereqRoute(graph, "BIO 101", "BCHM 201")).toEqual(["BCHM 101"]);
    });

    it("starts from the coreq node, so a partner's prerequisite counts as direct", () => {
      expect(prereqRoute(graph, "BCHM 101", "BCHM 201")).toEqual([]);
    });

    it("gives null between coreq partners (taken together, not in sequence)", () => {
      expect(prereqRoute(graph, "BCHM 101", "BCHM 102")).toBeNull();
    });
  });
});
