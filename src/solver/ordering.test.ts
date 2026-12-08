import { describe, expect, it } from "vitest";
import tinyExpected from "../../samples/tiny.expected.json";
import type { SectionId, Value } from "../model/types.ts";
import { tinyProblem } from "../testing/problem.ts";
import { createRng } from "../util/rng.ts";
import { nextSection, orderValues, sectionKeys, type SectionKey } from "./ordering.ts";
import { prune } from "./prune.ts";

const problem = tinyProblem();
const { domains } = prune(problem);
const keys = sectionKeys(problem, domains);
const sectionIds = problem.input.sections.map((section) => section.id);

/** The whole order nextSection gives, picking one section at a time until none are left. */
function pickAll(
  liveSize: ReadonlyMap<SectionId, number>,
  sectionKeysToUse: ReadonlyMap<SectionId, SectionKey>,
  mrv: boolean,
): SectionId[] {
  const left = [...sectionIds];
  const order: SectionId[] = [];
  for (let next = nextSection(left, liveSize, sectionKeysToUse, { mrv }); next !== undefined; next = nextSection(left, liveSize, sectionKeysToUse, { mrv })) {
    order.push(next);
    left.splice(left.indexOf(next), 1);
  }
  return order;
}

const sizes = new Map([...domains].map(([section, values]) => [section, values.length]));
const allSize = (size: number) => new Map(sectionIds.map((section) => [section, size]));
const course = (section: SectionId) => section.slice(0, -3); // "ENG 302-01" -> "ENG 302"

describe("sectionKeys", () => {
  it("gives each section its course depth (tiny.expected.json)", () => {
    for (const [section, key] of keys) expect(key.depth).toBe(tinyExpected.depth[course(section) as keyof typeof tinyExpected.depth]);
  });

  it("counts the sections each could clash with (tiny, worked by hand)", () => {
    // Everyone can meet at the same MWF times and nearly everyone could use
    // Hall A. ENG 110 (Lab C only, Adams) and ENG 201 (35 students, so not
    // Lab C; Baker or Chen) share no room and no instructor: the one pair
    // that can never clash.
    const degrees = Object.fromEntries([...keys].map(([section, key]) => [section, key.degree]));
    expect(degrees).toEqual({
      "ENG 101-01": 8,
      "ENG 110-01": 7,
      "ENG 150-01": 8,
      "ENG 201-01": 7,
      "ENG 202-01": 8,
      "ENG 301-01": 8,
      "ENG 302-01": 8,
      "ENG 350-01": 8,
      "ENG 401-01": 8,
    });
  });

  it("counts a shared room or conflict group only when the times can overlap", () => {
    const withGroup = tinyProblem((input) => ({ ...input, conflictGroups: [{ id: "G", sections: ["ENG 101-01", "ENG 201-01"] }] }));
    const at = (slot: string, room: string, instructor: string): Value[] => [{ slot, room, instructor }];
    const handmade = new Map<SectionId, Value[]>(sectionIds.map((section) => [section, []]));
    handmade.set("ENG 101-01", at("MWF 09:00-09:50", "Hall A", "ADAMS")); // A
    handmade.set("ENG 110-01", at("MWF 09:00-09:50", "Hall A", "BAKER")); // B: same room, same time as A
    handmade.set("ENG 150-01", at("MWF 10:00-10:50", "Hall B", "ADAMS")); // C: A's instructor, never A's time
    handmade.set("ENG 201-01", at("MWF 09:00-09:50", "Lab C", "CHEN")); // D: in a conflict group with A
    const degree = (section: SectionId) => sectionKeys(withGroup, handmade).get(section)?.degree;
    expect([degree("ENG 101-01"), degree("ENG 110-01"), degree("ENG 150-01"), degree("ENG 201-01")]).toEqual([2, 1, 0, 1]);
    expect(degree("ENG 202-01")).toBe(0); // no values at all: clashes with nothing
  });
});

describe("nextSection", () => {
  it("reproduces courseOrderWhenTied when every section has as many values left and the same degree", () => {
    const sameDegree = new Map([...keys].map(([section, key]) => [section, { ...key, degree: 0 }]));
    expect(pickAll(allSize(10), sameDegree, true).map(course)).toEqual(tinyExpected.courseOrderWhenTied);
  });

  it("puts fewest values first, breaking tiny's real ties by depth", () => {
    // 110 (5), 101 (10), 301 (12), 401 = 150 (15: 401 is deeper), 201 (20),
    // 302 = 350 (27: 302 is deeper), 202 (30).
    expect(pickAll(sizes, keys, true).map(course)).toEqual([
      "ENG 110", "ENG 101", "ENG 301", "ENG 401", "ENG 150", "ENG 201", "ENG 302", "ENG 350", "ENG 202",
    ]);
  });

  it("ignores how many values are left when MRV is off (for M7's comparison)", () => {
    expect(pickAll(sizes, keys, false).map(course)).toEqual(tinyExpected.courseOrderWhenTied);
  });

  it("breaks a depth tie by degree, higher first", () => {
    // ENG 101 and 110 are both depth 0; give 110 the higher degree.
    const busy110 = new Map([...keys].map(([section, key]) => [section, section === "ENG 110-01" ? { ...key, degree: 99 } : key]));
    expect(nextSection(["ENG 101-01", "ENG 110-01"], allSize(10), busy110, { mrv: true })).toBe("ENG 110-01");
  });

  it("breaks a full tie by section id when two sections share a course", () => {
    const twoSections = new Map<SectionId, SectionKey>([
      ["X-02", { depth: 1, degree: 1, course: "X" }],
      ["X-01", { depth: 1, degree: 1, course: "X" }],
    ]);
    expect(nextSection(["X-02", "X-01"], new Map([["X-01", 3], ["X-02", 3]]), twoSections, { mrv: true })).toBe("X-01");
  });

  it("returns undefined when no section is left", () => {
    expect(nextSection([], sizes, keys, { mrv: true })).toBeUndefined();
  });
});

describe("orderValues", () => {
  const values = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  const noSoftCost = () => 0;

  it("is the seeded shuffle when every score is equal (M2: no soft constraints yet)", () => {
    expect(orderValues(values, noSoftCost, createRng(5))).toEqual(createRng(5).shuffle(values));
  });

  it("gives the same order for the same seed and a different order for another", () => {
    expect(orderValues(values, noSoftCost, createRng(5))).toEqual(orderValues(values, noSoftCost, createRng(5)));
    expect(orderValues(values, noSoftCost, createRng(5))).not.toEqual(orderValues(values, noSoftCost, createRng(6)));
  });

  it("puts lower scores first, keeping the shuffled order among equal scores", () => {
    const shuffled = createRng(5).shuffle(values);
    const oddCostsOne = (value: number) => value % 2;
    expect(orderValues(values, oddCostsOne, createRng(5))).toEqual([
      ...shuffled.filter((value) => value % 2 === 0),
      ...shuffled.filter((value) => value % 2 === 1),
    ]);
  });
});
