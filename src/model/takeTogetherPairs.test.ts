import { describe, expect, it } from "vitest";
import { buildPrereqGraph, type PrereqGraph } from "./prereqGraph.ts";
import { classifyPair, pairReason, pairWeight, takeTogetherPairs, type CoursePair } from "./takeTogetherPairs.ts";
import tinyExpected from "../../samples/tiny.expected.json";
import type { TakeTogetherGroup } from "./types.ts";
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

describe("classifyPair", () => {
  const styles = [
    ["most-recent-only", buildPrereqGraph(engCourses, engMostRecent)],
    ["full-chain", buildPrereqGraph(engCourses, engFullChain)],
  ] as const;

  describe.each(styles)("ENG pathway, %s (eng-pathway.md matrix)", (_style, graph) => {
    const classify = (a: number, b: number) => classifyPair(graph, [], eng(a), eng(b));

    it("calls a course and its ancestor sequential, direct or not", () => {
      expect(classify(101, 201)).toBe("sequential"); // direct
      expect(classify(101, 302)).toBe("sequential"); // via 201 and 301
    });

    it("gives the same class whichever course comes first", () => {
      expect(classify(302, 101)).toBe("sequential");
      expect(classify(350, 202)).toBe("takeTogether");
    });

    it("calls siblings and cousins in one tree take-together", () => {
      expect(classify(202, 350)).toBe("takeTogether"); // siblings under 201
      expect(classify(150, 401)).toBe("takeTogether"); // cousins, two levels apart
    });

    it("calls every pair with the island ENG 110 neutral", () => {
      expect(classify(110, 101)).toBe("neutral");
      expect(classify(110, 302)).toBe("neutral");
    });
  });

  describe("explicit (overrides everything else, PLAN.md)", () => {
    const graph = buildPrereqGraph(engCourses, engMostRecent);
    const group = (...numbers: number[]): TakeTogetherGroup => ({ id: "G", courses: numbers.map(eng) });

    it("makes coreq partners explicit", () => {
      const bchm = buildPrereqGraph(bchmCourses, bchmRows);
      expect(classifyPair(bchm, [], "BCHM 101", "BCHM 102")).toBe("explicit");
      expect(classifyPair(bchm, [], "BCHM 102", "BCHM 101")).toBe("explicit");
    });

    it("makes courses in one TakeTogether group explicit, even across components", () => {
      expect(classifyPair(graph, [group(110, 101)], eng(110), eng(101))).toBe("explicit");
    });

    it("makes a TakeTogether group explicit even when one course requires the other", () => {
      expect(classifyPair(graph, [group(101, 201)], eng(101), eng(201))).toBe("explicit");
    });

    it("needs both courses in the SAME group", () => {
      const groups = [group(202, 110), group(350, 401)];
      expect(classifyPair(graph, groups, eng(110), eng(401))).toBe("neutral");
      expect(classifyPair(graph, groups, eng(202), eng(350))).toBe("takeTogether");
    });
  });

  it("fails loudly on courses missing from the graph, instead of calling them explicit", () => {
    // Two unknown ids both look up as "no node"; that must not count as the same node.
    const graph = buildPrereqGraph(engCourses, engMostRecent);
    expect(() => classifyPair(graph, [], "NOPE 1", "NOPE 2")).toThrow('unknown id "NOPE 1"');
  });

  it("leaves a coreq's partner sequential with the pair's prerequisites", () => {
    // BCHM 102 inherits BIO 101 through its coreq partner (shared node).
    const graph = buildPrereqGraph([...bchmCourses, course("BCHM 201")], [...bchmRows, prereq("BCHM 201", "BCHM 102")]);
    expect(classifyPair(graph, [], "BIO 101", "BCHM 102")).toBe("sequential");
    expect(classifyPair(graph, [], "BCHM 101", "BCHM 201")).toBe("sequential");
  });
});

describe("pairWeight", () => {
  /** Classifies the pair first, as takeTogetherPairs does, then weighs it. */
  const weigher = (graph: PrereqGraph, groups: TakeTogetherGroup[] = []) =>
    (a: number, b: number) => pairWeight(graph, classifyPair(graph, groups, eng(a), eng(b)), eng(a), eng(b));

  const styles = [
    ["most-recent-only", buildPrereqGraph(engCourses, engMostRecent)],
    ["full-chain", buildPrereqGraph(engCourses, engFullChain)],
  ] as const;

  describe.each(styles)("ENG pathway, %s (eng-pathway.md matrix)", (_style, graph) => {
    const weigh = weigher(graph);

    it("weighs same-depth pairs by seniority: 1 + depth", () => {
      expect(weigh(150, 201)).toBe(2); // both depth 1
      expect(weigh(202, 350)).toBe(3); // both depth 2
      expect(weigh(302, 401)).toBe(4); // both depth 3
    });

    it("halves the weight for each level apart", () => {
      expect(weigh(150, 301)).toBe(1.5); // gap 1: 1/2 * (1 + 2)
      expect(weigh(150, 401)).toBe(1); // gap 2: 1/4 * (1 + 3)
    });

    it("gives the same weight whichever course comes first", () => {
      expect(weigh(401, 150)).toBe(1);
    });

    it("gives sequential and neutral pairs weight 0", () => {
      expect(weigh(101, 302)).toBe(0); // sequential
      expect(weigh(110, 401)).toBe(0); // neutral
    });
  });

  describe("explicit pairs treat the gap as 0", () => {
    const graph = buildPrereqGraph(engCourses, engMostRecent);
    const groups: TakeTogetherGroup[] = [{ id: "G", courses: [eng(150), eng(401), eng(101), eng(201)] }];
    const weigh = weigher(graph, groups);

    it("weighs a grouped pair by seniority only: 150 & 401 is 4, not 1", () => {
      expect(weigh(150, 401)).toBe(4);
    });

    it("weighs a grouped pair that would otherwise be sequential", () => {
      expect(weigh(101, 201)).toBe(2); // depths 0 and 1
    });

    it("weighs coreq partners by their shared depth", () => {
      const bchm = buildPrereqGraph(bchmCourses, bchmRows);
      expect(pairWeight(bchm, "explicit", "BCHM 101", "BCHM 102")).toBe(2); // both depth 1
    });
  });

  describe("level floor (eng-pathway.md check 6: ENG 201 is Junior)", () => {
    const juniorCourses = engCourses.map((c) => (c.id === eng(201) ? course(c.id, 3) : c));

    describe.each([
      ["most-recent-only", buildPrereqGraph(juniorCourses, engMostRecent)],
      ["full-chain", buildPrereqGraph(juniorCourses, engFullChain)],
    ] as const)("%s", (_style, graph) => {
      const weigh = weigher(graph);

      it("moves weights with the deeper courses", () => {
        expect(weigh(202, 350)).toBe(4); // both depth 3 now (was 3)
        expect(weigh(302, 401)).toBe(5); // both depth 4 now (was 4)
        expect(weigh(150, 201)).toBe(1.5); // depths 1 and 2 now (was 2)
      });

      it("leaves the classes alone", () => {
        expect(classifyPair(graph, [], eng(202), eng(350))).toBe("takeTogether");
        expect(classifyPair(graph, [], eng(101), eng(201))).toBe("sequential");
        expect(classifyPair(graph, [], eng(110), eng(201))).toBe("neutral");
      });
    });
  });
});

describe("pairReason", () => {
  const graph = buildPrereqGraph(engCourses, engMostRecent);
  const fullChain = buildPrereqGraph(engCourses, engFullChain);
  const reason = (a: number, b: number, g = graph) =>
    pairReason(g, [], classifyPair(g, [], eng(a), eng(b)), eng(a), eng(b));

  describe("sequential", () => {
    it("names a direct prerequisite, later course first", () => {
      expect(reason(101, 201)).toBe("ENG 201 requires ENG 101");
      expect(reason(201, 101)).toBe("ENG 201 requires ENG 101");
    });

    it("names the courses in between, from either prerequisite style", () => {
      expect(reason(101, 302)).toBe("ENG 302 requires ENG 101 via ENG 201, ENG 301");
      expect(reason(101, 302, fullChain)).toBe("ENG 302 requires ENG 101 via ENG 201, ENG 301");
    });

    it("refuses a pair that is not sequential (a caller bug)", () => {
      expect(() => pairReason(graph, [], "sequential", eng(202), eng(350))).toThrow("not sequential");
    });
  });

  describe("take-together", () => {
    it("gives one depth when both match", () => {
      expect(reason(202, 350)).toBe("neither requires the other; both depth 2");
    });

    it("gives both depths, in pair order, when they differ", () => {
      expect(reason(150, 401)).toBe("neither requires the other; depths 1 and 3");
    });
  });

  describe("explicit", () => {
    it("names coreq partners", () => {
      const bchm = buildPrereqGraph(bchmCourses, bchmRows);
      expect(pairReason(bchm, [], "explicit", "BCHM 101", "BCHM 102")).toBe(
        "BCHM 101 and BCHM 102 are corequisites",
      );
    });

    it("names the TakeTogether group", () => {
      const groups: TakeTogetherGroup[] = [{ id: "First-year", courses: [eng(101), eng(110)] }];
      expect(pairReason(graph, groups, "explicit", eng(101), eng(110))).toBe(
        'listed together in TakeTogether group "First-year"',
      );
    });

    it("prefers the coreq when a pair is both coreqs and grouped", () => {
      const courses = [course("A"), course("B")];
      const g = buildPrereqGraph(courses, [coreq("A", "B")]);
      const groups: TakeTogetherGroup[] = [{ id: "G", courses: ["A", "B"] }];
      expect(pairReason(g, groups, "explicit", "A", "B")).toBe("A and B are corequisites");
    });

    it("refuses a pair that is not explicit (a caller bug)", () => {
      expect(() => pairReason(graph, [], "explicit", eng(202), eng(350))).toThrow("not explicit");
    });
  });

  it("says why a neutral pair is free", () => {
    expect(reason(101, 110)).toBe("no prerequisite links between them");
  });
});

describe("takeTogetherPairs", () => {
  it("lists every pair once, in catalog order, with class, weight and reason", () => {
    const courses = ["A", "B", "C"].map((id) => course(id));
    const graph = buildPrereqGraph(courses, [prereq("B", "A")]);
    expect(takeTogetherPairs(courses, graph, [])).toEqual([
      { a: "A", b: "B", class: "sequential", weight: 0, reason: "B requires A" },
      { a: "A", b: "C", class: "neutral", weight: 0, reason: "no prerequisite links between them" },
      { a: "B", b: "C", class: "neutral", weight: 0, reason: "no prerequisite links between them" },
    ]);
  });

  it("gives no pairs for a catalog of one course", () => {
    const courses = [course("A")];
    expect(takeTogetherPairs(courses, buildPrereqGraph(courses, []), [])).toEqual([]);
  });

  it("passes TakeTogether groups through to the classes", () => {
    const courses = [course("A"), course("B")];
    const groups: TakeTogetherGroup[] = [{ id: "G", courses: ["A", "B"] }];
    const [pair] = takeTogetherPairs(courses, buildPrereqGraph(courses, []), groups);
    expect(pair.class).toBe("explicit");
    expect(pair.weight).toBe(1); // both depth 0: 1 + 0
  });
});

describe("pathway oracle (samples/tiny.expected.json)", () => {
  /** Drops reasons: the oracle checks class and weight only. */
  const withoutReasons = (pairs: CoursePair[]) =>
    pairs.map(({ a, b, class: pairClass, weight }) => ({ a, b, class: pairClass, weight }));

  const counts = (pairs: CoursePair[]) => {
    const ofClass = (c: string) => pairs.filter((p) => p.class === c);
    return {
      sequential: ofClass("sequential").length,
      takeTogether: ofClass("takeTogether").length,
      neutral: ofClass("neutral").length,
      takeTogetherTotalWeight: ofClass("takeTogether").reduce((sum, p) => sum + p.weight, 0),
    };
  };

  describe.each([
    ["most-recent-only", engMostRecent],
    ["full-chain", engFullChain],
  ] as const)("%s prerequisites", (_style, rows) => {
    const pairs = takeTogetherPairs(engCourses, buildPrereqGraph(engCourses, rows), []);

    it("reproduces all 36 pairs exactly", () => {
      expect(withoutReasons(pairs)).toEqual(tinyExpected.pairs);
    });

    it("reproduces the totals: 14 sequential, 14 take-together (29.5), 8 neutral", () => {
      expect(counts(pairs)).toEqual(tinyExpected.pairCounts);
    });
  });

  it("gives identical pairs, reasons included, from both styles", () => {
    const mostRecent = takeTogetherPairs(engCourses, buildPrereqGraph(engCourses, engMostRecent), []);
    const fullChain = takeTogetherPairs(engCourses, buildPrereqGraph(engCourses, engFullChain), []);
    expect(fullChain).toEqual(mostRecent);
  });

  describe("level floor (eng-pathway.md check 6: ENG 201 is Junior)", () => {
    const juniorCourses = engCourses.map((c) => (c.id === eng(201) ? course(c.id, 3) : c));

    describe.each([
      ["most-recent-only", engMostRecent],
      ["full-chain", engFullChain],
    ] as const)("%s prerequisites", (_style, rows) => {
      const pairs = takeTogetherPairs(juniorCourses, buildPrereqGraph(juniorCourses, rows), []);

      it("keeps every class the same as the oracle", () => {
        expect(pairs.map((p) => p.class)).toEqual(tinyExpected.pairs.map((p) => p.class));
      });

      it("moves the weights", () => {
        expect(counts(pairs).takeTogetherTotalWeight).not.toBe(tinyExpected.pairCounts.takeTogetherTotalWeight);
      });
    });
  });
});
