import { describe, expect, it } from "vitest";
import { buildPrereqGraph } from "./prereqGraph.ts";
import { classifyPair } from "./takeTogetherPairs.ts";
import type { TakeTogetherGroup } from "./types.ts";
import {
  bchmCourses,
  bchmRows,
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
