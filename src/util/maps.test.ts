import { describe, expect, it } from "vitest";
import { addTo, mustGet } from "./maps.ts";

describe("mustGet", () => {
  it("returns the value stored under the key", () => {
    expect(mustGet(new Map([["a", 1]]), "a")).toBe(1);
  });

  it("returns falsy values too (0, empty string), not just truthy ones", () => {
    const map = new Map<string, number | string>([["zero", 0], ["empty", ""]]);
    expect(mustGet(map, "zero")).toBe(0);
    expect(mustGet(map, "empty")).toBe("");
  });

  it("throws, naming the key, when the key is missing", () => {
    expect(() => mustGet(new Map<string, number>(), "ENG 999")).toThrow('unknown id "ENG 999"');
  });
});

describe("addTo", () => {
  it("starts a list for a new key and appends for an existing one", () => {
    const map = new Map<string, number[]>();
    addTo(map, "a", 1);
    addTo(map, "a", 2);
    addTo(map, "b", 3);
    expect(map).toEqual(new Map([["a", [1, 2]], ["b", [3]]]));
  });
});
