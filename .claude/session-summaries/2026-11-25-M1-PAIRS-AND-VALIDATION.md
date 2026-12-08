# Session Summary: 2026-11-25 to 2026-11-30, M1 take-together pairs and input validation

Branch: `milestone1`. Commits made by the programmer during the session, in
order: `170d36b pull out shared code`, `4e4c3df take together pairs`,
`379766f finish tTPs`, `7106c6c weekly time`, `05485e1 cells with some input
checking`, `f7a30c1 validate inputs`, `4e1b4e0 validate input and some
housekeeping`, `f5a2773 validate prereqs`, `008bae2 validate take together`,
`1f6e33f validate refactor`, `5fff9d0 validate instructors`, `b71ca07
validate term`, `d8c440c validate term`, `5933175 validate input done`.
Piece 10's tests, the ROADMAP tick, the PROJECT-CONTEXT update and this file
are uncommitted at the time of writing.

## End state

- 245 tests pass (10 files). Coverage: statements 99.8%, branches 100%,
  functions 99.3%, lines 99.8%. The only uncovered file is still the
  placeholder `src/ui/App.tsx`.
- `npm run lint` clean, `npm run build` clean, all files ASCII-only.
- TypeScript `strict` is now on (it was missing from `tsconfig.app.json`;
  the existing code already passed it with zero errors).
- File organization checked at session end: root holds only Rule 1 files,
  `src/` only planned folders, every test next to its module.
- ROADMAP: three M1 boxes ticked this session (`takeTogetherPairs.ts`,
  pathway tests, `validateInput.ts`). Next: `io/buildProblem.ts`.

## Accomplished

1. **Shared test fixtures** moved to `src/testing/catalog.ts`.
2. **`prereqRoute`** in `prereqGraph.ts`: the LONGEST route between two
   courses, for "via" reasons, so both prerequisite styles give the same
   text; ties go alphabetically. `PrereqGraph` gained `parents`; `mustGet`
   is now exported with a neutral message.
3. **`src/model/takeTogetherPairs.ts`**: `classifyPair`, `pairWeight`,
   `pairReason` (the "why" only), `takeTogetherPairs`. All 36 pairs and the
   totals in `tiny.expected.json` match from both prerequisite styles,
   reasons included; the level-floor case keeps classes and moves weights.
4. **Input validation**, planned as 10 test-first pieces and built in full:
   - `src/model/weeklyTime.ts`: clock times, day letters (any order and
     case), slot ids, slot references (full or short form).
   - `src/io/cells.ts`: one reader per cell kind; never throws.
   - `src/io/tabs.ts`: messages, the shape check (`readTabs`), the per-row
     loop (`readRows`, spreadsheet row numbers, blank rows skipped), and the
     shared readers (`readReference`, `readParsed`, `withoutDuplicates`,
     `readGroups`, `idsOnTab`).
   - `src/io/validateCatalog.ts`: Courses, Prerequisites (with loop
     detection on the lowest row and PLAN's coreq wording), TakeTogether,
     Rooms, TimeSlots, Blackouts, Instructors, Qualifications.
   - `src/io/validateTerm.ts`: Sections, ConflictGroups, Settings (with
     `DEFAULT_SETTINGS` and notes for rows left out).
   - `src/io/validateInput.ts`: the single entry point, returning
     `{ errors, notes, input }`.
   - An end-to-end test: `validateInput(tiny)` feeds `buildPrereqGraph` and
     `takeTogetherPairs` and reproduces `tiny.expected.json`'s depths, all
     36 pairs, and the blocked slot. Broken copies of tiny.json check the
     exact messages for realistic admin mistakes.
5. **Docs**: PLAN.md and FILE-ORGANIZATION.md layout trees updated for the
   new files; PROJECT-CONTEXT records every decision below.

## Decisions (all the programmer's)

- Pair reasons hold only the "why"; "via" uses the longest route.
- Tests import sample JSON directly (`resolveJsonModule`).
- Validation layout: weeklyTime in `model/`; cells, tabs,
  validateCatalog, validateTerm and validateInput in `io/`. A separate
  `tabs.ts` was chosen over a circular import between validateInput and
  validateCatalog.
- Shared validation test helpers in `src/testing/validation.ts`.
- Messages use spreadsheet row numbers (header = row 1).
- Day letters accepted in any order and case.
- Results carry non-blocking notes alongside errors.
- Blank Prerequisites `type` is an error; one-member groups are errors; a
  pinned instructor need not be on Qualifications; instructors need a
  name; `maxSections` may be 0.
- Prerequisite loops are reported on the loop's lowest row, naming every
  row in it.
- Cross-tab cascades: option (a). References are checked against every id
  written on the referenced tab (`idsOnTab`), so a row dropped for another
  problem does not cause errors on other tabs. Slots are the exception
  (matched by time, so instructors' slot lists use validated slots).
- Strict mode on.

## Who wrote what

**Programmer:**
- Every design decision listed above.
- Spotted that the prompt cache had expired and asked for a mid-session
  check-in (rules re-read, state re-verified).
- All commits.

**Agent:**
- All code and tests written this session: `prereqRoute`,
  `takeTogetherPairs.ts`, `weeklyTime.ts`, `cells.ts`, `tabs.ts`,
  `validateCatalog.ts`, `validateTerm.ts`, `validateInput.ts`, their test
  files, `src/testing/catalog.ts` and `src/testing/validation.ts`.
- The `strict` and `resolveJsonModule` config lines.
- All doc edits, from the programmer's decisions.

**Agent slips, caught and fixed in session:**
- Left an empty `python` call in a shell command, which hung; stopped it.
- Staged a deletion with `git rm --cached` during the file split; unstaged
  it right away. (The programmer owns the index.)
- Wrote a cascade test that could not fail (every section used a slot
  group that survived); rewrote it to use a group only the broken row has.
- Wrote tests and code in one step for `classifyPair` and `idsOnTab`
  instead of showing the tests fail first.

## Proposed by the agent, not yet confirmed

- `"unscheduled"` as a hard violation the checker reports for a section
  with no value (carried over from last session).

## Worth walking through again

Ranked by how likely they are to trip up future maintenance:

1. **`prereqRoute`'s recursion** (seeding `known` with the start node so the
   search stops there; the "only parents that `from` reaches" filter; the
   sorted-parents tie-break). Offered, not yet taken up.
2. **The cross-tab cascade rule** (`idsOnTab` sets vs. validated lists, and
   why `reportLoop` filters rows naming a dropped course before
   `findCycle`).
3. **`readGroups`' cascade guard** (`groupsWithBadRows`) and the same idea
   in `validateSettings` (`mentioned`).
4. **The tab-checker pattern**: read every cell before returning null, so
   one row reports all of its problems.
5. **The order of rules in `classifyPair`** (explicit before sequential).
6. **Test patterns that may be new**: `describe.each` over both prerequisite
   styles, `as const`, `toMatchObject` for the oracle pairs.

---

## Continued after the piece-10 breakpoint: M1 finished

The session went on past the summary above. Everything below was added
on 2026-11-30, after the commit `5933175 validate input done`.

### End state

- **Milestone 1 is complete.** All 10 M1 ROADMAP boxes ticked; the
  pathway tests match the oracle; the checker finds zero violations in
  both reference schedules.
- 335 tests pass (24 files). Coverage: statements 99.9%, branches 100%,
  functions 99.4%, lines 99.8%. Lint and build clean; ASCII-only; file
  organization checked.

### Accomplished

1. **`prereqRoute` walkthrough** (item 1 of the list above), with three
   check-yourself questions and their answers.
2. **`src/io/buildProblem.ts`** and the `Problem` type in `types.ts`: the
   input, id lookups, and the tables `qualified`, `blockedBy`,
   `overlapping`, `conflictGroupsOf`.
3. **`src/constraints/constraint.ts`**: the `Constraint` interface (with
   the localCost contract in its doc comment), the `unaryHardConstraint`
   and `pairHardConstraint` factories, and `whenTheyMeet`.
4. **All 11 hard constraints** in `src/constraints/hard/`, one file each,
   each with `check` and `localCost` and its own tests, including
   agreement-rule tests for `roomClash` and `instructorMaxLoad`.
5. **`src/constraints/hardConstraints.ts`** (`HARD_CONSTRAINTS`) and
   **`src/checker/checkSchedule.ts`**.
6. **`src/testing/problem.ts`**: `tinyInput`, `tinyProblem(edit?)`,
   `tinyReference`, `changed`.

### Decisions (all the programmer's)

- `Problem` lives in `model/types.ts`; it holds only what the current
  milestone uses (graph and pairs join in M2/M3).
- Data rule: `check()` uses only `problem.input` and the id lookups;
  `localCost()` may use the precomputed tables.
- Problem tables have every id as a key, except `blockedBy`.
- `Constraint` interface in `constraints/constraint.ts`; the list in
  `constraints/hardConstraints.ts` (moved out of constraint.ts at the
  agent's suggestion, to avoid a runtime circular import).
- localCost contract and the agreement rule (sum of localCost = sum of
  violation cost x sections named).
- Hard cost units: 1 per violation; `instructorMaxLoad` = sections over.
- `"unscheduled"` confirmed: the checker reports unplaced sections.
- Unary and pair factories; one violation per clashing pair.
- Pins are enforced by `instructorQualified` (the pin counts as qualified).
- Instructor unavailability is judged by time (overlap), not slot id.
- Schedule ids are trusted (a bad one is a bug and throws).
- `mustGet` move to `src/util/` deferred until after the constraints.

### Who wrote what

**Programmer:** every decision above; all commits.

**Agent:** `buildProblem.ts`, the `Problem` type, `constraint.ts`,
`hardConstraints.ts`, all 11 `hard/*.ts`, `checkSchedule.ts`, all their
tests, `src/testing/problem.ts`, and the doc updates.

**Agent slips, caught and fixed:**
- A shell heredoc with an apostrophe in a test name failed to parse;
  nothing was written; the files were rewritten with the file tool.
- Proposed putting `HARD_CONSTRAINTS` in constraint.ts, then caught the
  circular import before writing it and asked for a separate file.
- `HARD_CONSTRAINTS` and its test were written together (it is a data
  list), not test-first.

### Worth walking through again (updated)

`prereqRoute` has now been walked through; remove it from the list above.
New items, ranked:

1. **The two factories in `constraint.ts`**, especially
   `pairHardConstraint`'s two paths (every pair once in check; own section
   first, own entry skipped, `overlapping` table in localCost) and why the
   rule must be symmetric.
2. **The localCost contract and agreement rule**, with the worked
   examples in `roomClash.test.ts` (three-way clash) and
   `instructorMaxLoad.test.ts`.
3. **The check()/localCost() data rule**, and why `qualified` and
   `blockedBy` have no user yet.

### Session close (also done)

- **`mustGet` and `addTo` moved** from `prereqGraph.ts` to
  `src/util/maps.ts` (move-only; bodies and messages unchanged; 12 imports
  repointed; `maps.test.ts` added). 339 tests pass.
- **Documentation review**, every doc checked against the code:
  - PLAN.md: the `instructorQualified` and `instructorAvailable` rows now
    match the decisions; the agreement rule, `Problem`, the data rule and
    the cost units are stated precisely; the checker paragraph mentions
    unscheduled sections; layout lists `maps.ts` and the constraint files.
  - PROJECT-CONTEXT.md: "What Works" regrouped by folder in pipeline
    order; two stale facts fixed (`mustGet`'s home, where
    `HARD_CONSTRAINTS` lives); two Known Issues added (unused `qualified`
    and `blockedBy`; agreement rule tested on two constraints only);
    Current Phase Goals rewritten for M2, with a draft order and the open
    questions to settle when planning.
  - FILE-ORGANIZATION.md: tree cross-checked against the disk (every file
    listed, every "(exists)" real); `util/maps.ts` added.
  - samples/README.md: mentions the `courseOrderWhenTied` ordering oracle.
  - PROMPT-QUICK-REF.md: two prompts updated for the split validation
    files; four missing prompts added to Quick Navigation.
  - README.md, ROADMAP.md, CLAUDE.md, eng-pathway.md: checked, accurate.

### Next session

Start Milestone 2 with the "Milestone Start" prompt (PROMPT-QUICK-REF).
PROJECT-CONTEXT's Current Phase Goals has the draft order and the open
questions; the most consequential is the budget (steps vs. time), since
PLAN also promises same seed => same output.
