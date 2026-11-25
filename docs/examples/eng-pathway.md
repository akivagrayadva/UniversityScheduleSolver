# Worked example: ENG pathway (take-together spread)

A hand-worked reference for the take-together rule in
[PLAN.md](../PLAN.md#student-pathways-take-together-spread). It becomes the
`samples/tiny` dataset, and every number here is a test expectation.

Simplifications for this example: one section per course; only time slots
matter (rooms and instructors are unlimited).

## Input

Nine courses: ENG 101, 110, 150, 201, 202, 301, 302, 350, 401.

The Prerequisites tab may list **full chains**:

| course | requires |
|---|---|
| 150 | 101 |
| 201 | 101 |
| 202 | 101, 201 |
| 301 | 101, 201 |
| 350 | 101, 201 |
| 302 | 101, 201, 301 |
| 401 | 101, 201, 301 |

...or only the **most recent** prerequisite (`202 <- 201`, `301 <- 201`,
`350 <- 201`, `302 <- 301`, `401 <- 301`, `150 <- 101`, `201 <- 101`).
**Both must produce identical results below.** ENG 110 has no prerequisites
and is required by nothing (an island).

## Graph facts

```
101 -+- 150
     `- 201 -+- 202
             |- 350
             `- 301 -+- 302
                     `- 401
110   (island)
```

| Course | Depth | Ancestor set | Component |
|---|---|---|---|
| 101 | 0 | - | main |
| 110 | 0 | - | island |
| 150 | 1 | 101 | main |
| 201 | 1 | 101 | main |
| 202 | 2 | 101, 201 | main |
| 301 | 2 | 101, 201 | main |
| 350 | 2 | 101, 201 | main |
| 302 | 3 | 101, 201, 301 | main |
| 401 | 3 | 101, 201, 301 | main |

## Pair classification

`weight = 2^(-|depth gap|) * (1 + max depth)`. S = sequential (free to
overlap), - = neutral, number = take-together weight.

|     | 101 | 110 | 150 | 201 | 202 | 301 | 350 | 302 | 401 |
|-----|-----|-----|-----|-----|-----|-----|-----|-----|-----|
| **101** |  | - | S | S | S | S | S | S | S |
| **110** | - |  | - | - | - | - | - | - | - |
| **150** | S | - |  | 2 | 1.5 | 1.5 | 1.5 | 1 | 1 |
| **201** | S | - | 2 |  | S | S | S | S | S |
| **202** | S | - | 1.5 | S |  | 3 | 3 | 2 | 2 |
| **301** | S | - | 1.5 | S | 3 |  | 3 | S | S |
| **350** | S | - | 1.5 | S | 3 | 3 |  | 2 | 2 |
| **302** | S | - | 1 | S | 2 | S | 2 |  | 4 |
| **401** | S | - | 1 | S | 2 | S | 2 | 4 |  |

Totals over all 36 pairs: **14 sequential, 14 take-together (total weight
29.5), 8 neutral** (every pair involving 110).

How to read a few cells:
- **302 & 401 = 4:** same depth (gap 0), deepest level (1 + 3). Seniors
  needing both is the worst conflict.
- **202 & 350 = 3:** siblings at depth 2.
- **150 & 301 = 1.5:** "cousins": a student who has finished 101 and 201
  can take both, but they are a level apart.
- **150 & 401 = 1:** two levels apart; possible, but the least likely combination.
- **101 & anything in the main tree = S:** 101 can sit on top of all of them.

## Best possible schedules (brute force, all assignments)

| Time slots | Minimum cost | One optimal layout (`/` = same slot, `;` = next slot) |
|---|---|---|
| 5 | **0** | 101/110/150; 201/202; 301/302; 350; 401 |
| 4 | **1** | 101/110/150/302; 201/202; 301/401; 350 |
| 3 | **3.5** | 101/110/150/202; 201/301/302; 350/401 |

- **5 slots is the minimum for zero cost:** {150, 202, 350, 302, 401} are
  pairwise take-together, so they need five different slots. (In general
  the minimum equals the largest set of mutually take-together courses in a
  component, by Dilworth's theorem.)
- **With 4 slots** the only cost-1 overlap is 150 with 302 or 401: an
  intro-level elective under a senior course. The rule prefers that over
  any sibling clash.
- **101 and 110 are always free riders:** in every optimal layout they share
  a slot with something at no cost.

## Ordering (backtracking tie-break)

Deepest first, then course id:

```
302, 401, 202, 301, 350, 150, 201, 101, 110
```

## Test expectations

1. Full-chain and most-recent-only Prerequisites produce identical depths,
   classes and weights.
2. The pair matrix above is reproduced exactly.
3. The checker scores each layout in the table above at exactly its
   minimum cost.
4. With 5 slots the solver reaches cost 0; with 4 slots, cost 1.
5. Section ordering matches the list above when MRV and degree are tied.
6. **Level floor:** with ENG 201 given `level = Junior` (3, floor 2), depths become
   201 -> 2; 202, 301, 350 -> 3; 302, 401 -> 4. 101, 110 and 150 are
   unchanged. Classes (sequential / take-together / neutral) are unchanged;
   only weights move.
