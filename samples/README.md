# Samples

Each sample is a JSON file with one key per spreadsheet tab (`Courses`,
`Sections`, `TimeSlots`, ...). Each key holds an array of rows keyed by column
name, with values written the way a spreadsheet cell would hold them
(`"MWF"`, `"09:00"`, `"lab, projector"`). The workbook reader produces this
same shape, so the solver can be built and tested before any spreadsheet
code exists. Column meanings are in [docs/PLAN.md](../docs/PLAN.md#input-one-spreadsheet-one-tab-per-concept).

| File | Purpose |
|---|---|
| `tiny.json` | The 9-course ENG pathway from [docs/examples/eng-pathway.md](../docs/examples/eng-pathway.md), one section each |
| `tiny.expected.json` | Its expected results: blocked slots, depths, the course order when MRV and degree tie (deepest first, then id; for `ordering.ts`), all 36 course pairs, and two complete reference schedules (each with zero hard violations) |
| `ewu-catalog.json` | A real department's catalogue (EWU computer science, 2025-26): 165 courses with prerequisites and lab coreqs, and the rooms, time slots, instructors (as codes) and qualifications of all three terms. Catalog tabs only; each `ewu-<term>.json` adds a term. See [docs/examples/ewu-2025-26.md](../docs/examples/ewu-2025-26.md) |
| `ewu-fall-2025.json` | Fall 2025's term tabs: 46 sections, lecture/lab conflict pairs, default Settings |
| `ewu-fall-2025.expected.json` | The timetable the department published for fall 2025 (zero hard violations) |
| `ewu-winter-2026.json` | Winter 2026's term tabs: 44 sections, lecture/lab conflict pairs, default Settings |
| `ewu-winter-2026.expected.json` | The timetable the department published for winter 2026 (zero hard violations) |
| `ewu-spring-2026.json` | Spring 2026's term tabs: 48 sections, lecture/lab conflict pairs, default Settings. M2's acceptance case |
| `ewu-spring-2026.expected.json` | The timetable the department published for spring 2026 (zero hard violations) |

The `ewu-*` files come from the department's planning documents, which stay
off git on the programmer's machine (`samples/real_sample-ewu_spring_2026/`,
gitignored), together with the key from instructor codes to names. Room
capacities, enrollments and a few other values are neutral stand-ins; the
worked example lists every one.

## `tiny.json` at a glance

- **6 time slots, 5 usable:** MWF 12:00 meets during Common Hour (a `Never`
  blackout, W 12:00-13:30), so it's blocked.
- **3 rooms:** ENG 101 (60 students) fits only Hall A; ENG 110 needs
  `computers`, so it's in Lab C.
- **6 instructors**, at most 2 sections each. Dr. Diaz is unavailable at
  9:00. ENG 401 is pinned to Dr. Evans.
- **Settings:** only take-together overlap is on (`High`, weight 20), so
  every expected cost is purely the pathway cost x 20.

Rooms and instructors are real constraints here, but they never change the
best possible cost:

| Usable slots | Minimum pathway cost | Weighted cost | Reference schedule |
|---|---|---|---|
| 5 | 0 | 0 | `fiveSlots` |
| 4 (MWF 15:00 removed) | 1 | 20 | `fourSlots` |

A test makes the 4-slot variant by removing `MWF 15:00-15:50` from `TimeSlots`.
Removing any other usable slot also gives minimum cost 1.

Note: some layouts in the worked example put 4 courses in one slot. Those
are fine for checking pathway cost alone, but `tiny.json` has only 3 rooms,
so they would also produce room violations here. Use the reference schedules
in `tiny.expected.json` for full-checker tests.
