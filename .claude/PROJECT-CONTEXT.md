# Project Context for AI Agents

**Read this file at the start of every development session.**

## Project Overview

**Name:** Course Correction (repository: UniversityScheduleSolver)
**Purpose:** A browser-based university course scheduler built on constraint
satisfaction (CSP). An admin loads a spreadsheet, sets a few priorities,
clicks Solve, and compares several alternative weekly schedules, each with a
report explaining every decision. No machine learning, no server, no stored
data.
**Language:** TypeScript. React + Vite for the UI; the solver core is plain
TypeScript.
**Current Phase:** Milestones 1 (data model and checker), 2 (core solver,
hard constraints only), 3 (soft constraints and repair) and 4 (multiple
results) are complete (M4 on 2026-12-08): the solver reaches
eng-pathway's optimum on tiny, schedules all three real EWU terms with
zero hard violations and a lower soft cost than the department's own
timetables (by our cost model), returns a best-effort schedule for
over-constrained input, and builds N distinct, ranked, independently
checked options per problem, deterministically. Milestone 5 (user
interface) is built (2026-12-08): the whole solver runs in the browser,
in a Web Worker, as a Load / Review / Results wizard, live on GitHub
Pages. It is done once the programmer's end-to-end check (locally and
live) passes. Milestone 6 (spreadsheet I/O) is next.

**Where the truth lives:**
- [../docs/PLAN.md](../docs/PLAN.md) - **How it works** (design, constraints, algorithms, layout)
- [../ROADMAP.md](../ROADMAP.md) - **What to build next** (milestones, checklist)

If this file disagrees with PLAN.md on design, PLAN.md wins. Point out the
mismatch so this file can be fixed.

## Reference Material (Not Part of This Project)

`.claude/Sample TS Project/` holds a finished, unrelated project
(IngredientPredictor) kept only as an example of how these `.claude/` docs
and prompts were used before. It is gitignored and will be deleted after
development.

- Do NOT apply its rules, commands, tooling, or file layout here. It uses
  Jest, ESLint, Zod, ts-node, kebab-case files, and `__tests__/` folders;
  this project uses none of those.
- Do NOT modify anything inside it.
- Only open it when the programmer asks you to.

## Critical Development Rules

### Code Authorship (Hybrid Workflow)

There is no HOMEWORK-MANIFESTO.md in this project, on purpose. The class
allows AI-generated code, and this project is a deliberate experiment in a
hybrid workflow: AI agents may write code, but the programmer must be able
to own, maintain, and extend all of it long after initial development. Code
the programmer can't work in is a failure even if it passes every test.

DO NOT:
- Write large blocks of code without explaining your rationale
- Act without the permission of the programmer
- Make changes that the programmer does not understand
- Hand over finished code without walking through it

DO:
- Write code when asked, in small reviewable pieces (one file or function at a time)
- Explain each piece in plain language: what it does, why it is built that
  way, and what alternatives were rejected
- Point out the parts most likely to need changing later, and how to change them
- Explain your thought process using uncomplicated language
- Act as the "passenger" in a pair-programming context (where the programmer is the "driver")
- Proof-read the codebase and identify errors in programmer-written code
- Identify code the programmer does not seem to understand, and offer to walk through it
- Track progress of the project, including who wrote what (see Session Checklist)

### Testing Philosophy (NON-NEGOTIABLE)

The checker and the hand-worked examples are the test oracles. They exist so
the solver's output can be trusted without trusting the solver.

**BEFORE writing any new code, you MUST:**

1. **Write tests first** - For new features, write at least one test before implementing
2. **Run tests with coverage** - `npm run test:coverage` passes, including the coverage thresholds
3. **Run lint and build** - `npm run lint` is clean and `npm run build` type-checks

**Project-specific test rules:**

- **Checker before solver.** `src/checker/checkSchedule.ts` and its tests
  (M1) come before any solver code (M2). Every solver test confirms its
  output with the checker, which uses only each constraint's `check()`.
- **Hand-worked oracles are expectations.** `docs/examples/eng-pathway.md`
  and `samples/tiny.expected.json` give exact numbers. Tests reproduce them
  exactly. If code and oracle disagree, work out which one is wrong before
  changing either.
- **Equivalent inputs give equal results.** Full-chain and most-recent-only
  prerequisite lists must produce identical pairs, depths, and weights.
- **`check()` and `localCost()` agree.** For every constraint, a test
  asserts the `localCost` terms add up to the `check()` total (M3).
- **Determinism.** All randomness goes through `src/util/rng.ts`. Same
  input + same seed => same output, and there is a test for it.
- **Bad input never crashes.** Invalid input yields plain-language errors;
  over-constrained input yields a best-effort schedule with flagged
  violations. Neither throws.

**Test types:**
- **Unit test** - Every pure function (overlap, graph, pair classification, each constraint)
- **Oracle test** - Against `samples/` and `docs/examples/`
- **Invariant test** - Properties that must always hold (the rules above)
- **Integration test** - Input -> `validateInput` -> `buildProblem` -> solve -> checker

**Coverage (NON-NEGOTIABLE):** `npm run test:coverage` fails if statements,
branches, functions, or lines drop below **80%**. Coverage exists to make a
missing or broken test obvious, so:
- Every source file in `src/` is measured, including files no test imports
  (they show as 0%). Only test files, `src/testing/`, and `src/main.tsx` are
  excluded (see `vite.config.ts`).
- Never lower a threshold or add an exclusion to make a run pass. Add the
  missing test, or ask the programmer.
- Every test file under `src/` runs: Vitest matches `*.test.ts`,
  `*.test.tsx`, `*.spec.ts`, and `*.spec.tsx`. Use `*.test.ts(x)` by
  convention.

### Code Quality Standards

- **Solver core has no React or DOM imports.** `src/model`, `src/constraints`,
  `src/solver`, `src/checker`, `src/trace`, `src/compare` and `src/util` must
  run in Node under Vitest. Only `src/ui` and `src/worker` touch the browser.
- **One file = one task or algorithm.** Each constraint is its own file in
  `src/constraints/hard/` or `src/constraints/soft/` and implements the
  shared `Constraint` interface from PLAN.md.
- **KISS.** Build only what the current milestone needs. Stretch items wait
  until every core item is done.
- **`check()` is written for obviousness, `localCost()` for speed.** Never
  let the checker reuse solver state or the `localCost` path.
- **No `any`.** If a shape is unknown, validate it and narrow the type.

```
-- NEVER: raw spreadsheet rows flowing into the solver
function build_problem(rows)
  return { sections: rows.Sections }       -- unchecked strings, unknown ids
end

-- ALWAYS: validate at the boundary, then trust the types
function build_problem(rows)
  result = validate_input(rows)            -- io/validateInput.ts
  if result has errors: return errors      -- "Sections row 14: instructor 'Dr. Smth' ..."
  return problem from result.data          -- typed, ids resolved
end
```

(Above is pseudocode. Apply the pattern in TypeScript.)

### Error Handling

- Never silently catch errors
- All external data (spreadsheet or JSON input) is validated once, in
  `src/io/validateInput.ts`, before it reaches `buildProblem`. Downstream
  code trusts the typed `Problem` and does not re-validate.
- Validation is hand-written TypeScript. Do not add Zod or another schema
  library (see Decisions Made).
- Messages are for non-expert admins: plain language, naming the tab and row
  (or the section, slot, or blackout window) involved. See PLAN.md for the
  phrasing style.
- Constraint violations are results, not errors. They are returned and
  shown, never thrown.

### Code Maintainability (HUMAN-MAINTAINED CODEBASE)

**This code will be maintained by humans.** Write code that is easy to understand and modify.

**DRY (Don't Repeat Yourself):**
- **Never duplicate helper functions** across test files
- Shared test helpers (for example, loading `samples/tiny.json` or building
  a small schedule) go in `src/testing/`. Propose the file before creating it.
- If you find yourself copying code, extract it to a shared location first

**Documentation:**
- Write comments for exported functions
- Explain "why" not just "what" in complex logic
- Don't over-comment obvious code

**Code Organization:**
- Keep functions focused (single responsibility)
- Use descriptive names that explain intent
- Group related functionality in the same file
- Don't create files with just one small function (constraint files are the
  exception: one constraint per file, by design)

### File Organization (MANDATORY)

**BEFORE creating ANY file, read:** [FILE-ORGANIZATION.md](FILE-ORGANIZATION.md)

**Critical rules:**
- Root = MINIMAL (README, ROADMAP, LICENSE, CLAUDE.md, `index.html`, configs only)
- Design and user-facing docs go in `docs/`; hand-worked examples in `docs/examples/`
- Sample datasets go in `samples/`
- AI context goes in `.claude/`
- Source code goes in `src/`, one folder per concern, as laid out in PLAN.md
- Source files are `camelCase.ts`; tests are `camelCase.test.ts` next to the file they test
- **Always propose location before creating**

## Current Project State

### What Works

**Milestones 1-4 are complete, and M5 is built** (all on 2026-12-08). 687
tests in 55 files pass; coverage 100% statements, branches, functions and
lines.
`npm run test:coverage`, `npm run lint` and `npm run build` pass; all
tracked files are ASCII-only.

By folder. The pipeline runs top to bottom: raw input -> `validateInput`
-> `buildProblem` -> constraints -> `checkSchedule`.

- **Tooling:** Vite + React 19 + TypeScript; Vitest with
  `@vitest/coverage-v8` (80% thresholds over all of `src/`); oxlint.
  `tsconfig.app.json` has `strict` (null checks enforced) and
  `resolveJsonModule` (tests import `samples/*.json` directly).
  `vite.config.ts` sets `testTimeout: 30_000` (M4): real-term solves take
  seconds by design, and on battery under coverage the 5 s default failed
  a different test each run; no test sets its own timeout.
  UI tests (M5) run in jsdom with
  React Testing Library and user-event (dev-only): a test file opts in
  with a `// @vitest-environment jsdom` first line and calls
  `afterEach(cleanup)`; every other test runs in plain Node. Deployed by
  `.github/workflows/deploy.yml` to GitHub Pages on a push to `main`
  (live since 2026-12-08); `vite.config.ts` sets `base` to the repo's
  subpath.
- **`src/util/`:** `rng.ts` (seeded mulberry32: `next`, `int`, `pick`, `shuffle`), `maps.ts` (`mustGet`,
  `addTo`) and `format.ts` (M5: `formatNumber`, at most 2 decimals, for
  costs the admin reads).
- **`src/model/`:**
  - `types.ts`: every shared type: the validated input shapes,
    `ValidInput`, `Problem`, `Value`, `Schedule` (a Map), `Violation`, and
    the `HardConstraintId` / `SoftConstraintId` unions.
  - `weeklyTime.ts`: `parseClock` / `formatClock`, `parseDays` (any order
    and case, normalized), `formatWeeklyTime` (the slot id format, also
    used for blackout windows), `parseSlotRef` (full or short form).
  - `slotOverlap.ts`: `weeklyTimesOverlap` (shared day + overlapping
    times, exclusive end), for slot vs. slot and slot vs. blackout.
  - `prereqGraph.ts`: `groupCoreqs`, `findCycle` (path + rows),
    `ancestorSets`, `courseDepths` (level floor), `courseComponents`,
    `buildPrereqGraph` (also keeps node-level `parents`), `prereqRoute`
    (longest route, for "via" reasons; ties alphabetical). Matches the
    oracle from both prerequisite styles, including the level-floor case.
  - `takeTogetherPairs.ts`: `classifyPair`, `pairWeight`, `pairReason`
    (the "why" only), `takeTogetherPairs` (every pair once, catalog
    order). All 36 pairs and the totals in `tiny.expected.json` match from
    both prerequisite styles, reasons included.
- **`src/io/`** (validation, then the problem):
  - `cells.ts`: `readCells(row)` (`text`, `optionalText`, `wholeNumber`,
    `list`, `choice`; accepts text or numbers; never throws) and
    `isBlankRow`.
  - `tabs.ts`: `InputMessage` / `MessageLog` / `formatMessage`,
    `readTabs` (shape check), `readRows` (per-row loop; spreadsheet row
    numbers; blank rows skipped), and the shared readers `readReference`,
    `readParsed`, `withoutDuplicates`, `readGroups`, `idsOnTab`.
  - `validateCatalog.ts`: one checker per catalog tab: TimeSlots,
    Blackouts, Courses, Prerequisites (with loop detection), TakeTogether,
    Rooms, Instructors (with slot lists), Qualifications.
  - `validateTerm.ts`: Sections, ConflictGroups, Settings (with
    `DEFAULT_SETTINGS` and a note for each row left out).
  - `validateInput.ts`: `validateInput(raw)` -> `{ errors, notes, input }`,
    with `input` null on any error. One typo gives one message, across tabs.
  - `buildProblem.ts`: `buildProblem(input)` -> `Problem`: the input, id
    lookups, and the tables `overlapping`, `conflictGroupsOf`, `depthOf`
    (course depth, for M2's ordering), `pairWeight` (explicit and
    take-together pairs only, both ways round) and `sectionCount` (0 for a
    course not offered). The prerequisite graph is built once for depths
    and pairs. `qualified` and `blockedBy` were removed at the start of M3
    (never used).
    Can't fail.
- **`src/constraints/`:**
  - `constraint.ts`: the `Constraint` interface (localCost contract in its
    doc comment), the factories `unaryHardConstraint`,
    `unarySoftConstraint`, `pairHardConstraint` and `pairSoftConstraint`
    (thin wrappers around two private general ones; a soft rule's
    `Finding` may carry a cost other than 1), the `SoftConstraint` type
    (a constraint whose id is a soft id, so Settings can be looked up
    without a cast), and `whenTheyMeet`.
  - `hard/`: all 11 hard constraints, one file each, each with `check`,
    `localCost` and its own tests (7 unary, 3 binary, and
    `instructorMaxLoad`, the one global rule).
  - `hardConstraints.ts`: `HARD_CONSTRAINTS`, all 11 in PLAN's order.
  - `soft/` (M3): all six soft constraints, one file each: `primeTime`, `blackoutAvoid`,
    `instructorPreference` (exact slot; never for an instructor with no
    preferences), `roomFit` (empty-seat fraction) and `sectionSpread`
    (two sections of one course at overlapping times; none in any real EWU
    timetable) and `takeTogetherOverlap` (one violation per overlapping
    section pair, weight / (|A| x |B|); written without the factory so
    check() works from the input and localCost() from the tables; scores
    eng-pathway's layouts 0 / 1 / 3.5; the real EWU timetables cost
    164.3 / 132.4 / 169.1), each with `check`, `localCost` and its own tests.
  - `softConstraints.ts`: `SOFT_CONSTRAINTS`, all 6 in PLAN's order.
  - **The agreement rule holds for all 17 constraints** (`constraint.test.ts`):
    on 40 seeded random schedules over a richer tiny (extra sections, an
    Avoid window, a restricted room, a conflict group, a partly overlapping
    slot of another group) and the three real EWU timetables, plain and
    shaken. Every rule also reports a violation somewhere, so no agreement
    is empty; a planted localCost bug fails it on the first schedule.
- **`src/trace/trace.ts`:** the `TraceEvent` type (PLAN's shape; a trace
  is a plain list of prune, search and repair events).
- **`src/trace/whyHere.ts`** (M5): `whyHere(section, scored, problem)` ->
  sentences: how many (slot, room, instructor) combinations, how many
  passed the fixed rules and what each rule removed (from the trace's
  prune events), where it went and its weighted soft cost there (or why
  it was not placed), and every violation naming it. Works for any scored
  schedule, the published timetable included. Hand-worked on tiny: ENG
  101-01 has 108 combinations, 10 left.
- **`src/solver/prune.ts`** (M2): `prune(problem)` -> `domains` (every
  combination that breaks no unary rule, by slot, room, instructor in tab
  order), `events` (one per section and rule, counting each removed value
  under the first rule it breaks; kept + counted = all), and
  `unplaceable` (sections with no value, one reason per rule with the
  rule's own check() message as an example). An EWU term prunes in under
  90 ms on the benchmark laptop.
- **`src/solver/ordering.ts`** (M2): `sectionKeys` (depth, and degree:
  other sections it could clash with, judged per dimension with a time
  overlap required), `nextSection` (MRV switchable, then deepest, degree,
  course id, section id; plain character order, never locale order) and
  `orderValues` (seeded shuffle, then a stable sort by score; M2's score
  is always 0). Reproduces `courseOrderWhenTied`.
- **`src/solver/backtrack.ts`** (M2): backtracking over prune's domains
  (live domains as position lists), one check and one step per value
  tried, a check budget (may run over by one forward-checking pass), the
  best partial schedule (most placed) when it stops, status `complete` /
  `outOfBudget` / `exhausted`, assign and backtrack trace events.
  `forwardCheck` (switchable, as is MRV): after each placement, re-tests
  every live value elsewhere (one check each) against the new section
  alone for pair rules, and against the full schedule for
  `instructorMaxLoad` only when the instructor matches; reports the first
  section emptied. Invariant tested by replaying the real winter
  timetable. Single attempts get trapped on real data (with forward
  checking: winter 11 of 20 seeds, spring 14 of 20), hence restarts.
- **`src/solver/restarts.ts`** (M2): `searchWithRestarts`: attempts with
  their own seeds (from the option's RNG) and caps that grow by half,
  within the total budget; stops at the first complete or exhausted
  attempt; returns the complete schedule or the best partial; the trace
  keeps the returned attempt's events plus one `restart` event per other
  attempt. Every one of seeds 1-10 completes all three EWU terms, within
  4 attempts (median 0.055 s over fall and winter, on battery).
- **`src/solver/solve.ts`** (M2-M4): `solve(problem, { seed,
  searchCheckBudget?, repairCheckBudget?, mrv?, forwardChecking?, penalty? })`:
  prune, then up to `REPAIR_RUNS` x (search with restarts, ordered by
  `valueScore` + penalty -> minConflicts with the penalty), keeping the
  best by real cost + penalty, stopping early at zero or a spent budget;
  returns schedule, real cost (`scheduleCost`, never the penalty; without
  a penalty every result is identical to M3's), the winning run's search
  status, checks / steps / attempts / runs, unplaceable sections, one
  trace (prune, then the winning run's search and repair events) and
  violations from `checkSchedule`. Tested end to end from raw JSON: tiny
  reaches eng-pathway's optimum (0 with 5 slots, 20 with 4) for seeds
  1-10; all three EWU terms with zero hard violations; repair lowers EWU's
  soft cost. A full real-term solve takes 3-8 s on battery (fall and
  winter about 3.5 s, spring up to 7.9 s; measured 2026-12-08); tests
  about real terms use a short repair budget.
- **`src/solver/cost.ts`** (M3): `Cost` = `{ hard, soft }`;
  `scheduleCost` (from the checker; soft x priority weight),
  `compareCost` (hard first, soft within `SOFT_COST_EPSILON` ties),
  `valueScore` (weighted soft localCost, for value ordering) and
  `moveDelta` (exactly how the total changes when one section moves:
  localCost differences for unary and pair rules, check() before and after
  for `instructorMaxLoad`, whose localCost difference is not a true
  change). Exactness is tested on random and real moves.
- **Value ordering by soft cost** (M3): `backtrack`'s `score` is optional
  (left out: a plain seeded shuffle, nothing scored; given: one check per
  value scored); `restarts.ts` `scoreFor` gives it to the first attempt
  only; `solve.ts` passes `valueScore`. After search alone, tiny's soft
  cost is 0 or 30 with 5 slots and 30 or 60 with 4 (the optimum 20 needs
  minConflicts). On EWU the median search result scores below the
  department's own timetables by our cost model (fall 2,114 vs 3,343;
  winter 2,360 vs 2,704; spring 2,934 vs 3,441), which does not see real
  preferences, enrollments or campus travel.
- **`src/solver/minConflicts.ts`** (M3): repair from the
  search's schedule. A move picks a seeded-random section with a hard
  problem, else soft cost, or (chance `REPAIR_WALK_CHANCE`) any placeable
  section; tries its pruned values with `moveDelta`; takes the best, with
  staying put always a candidate, so the cost never rises. Exact running
  total (equals `scheduleCost`), one `repair` event per move, stops at
  zero cost, its budget, or `REPAIR_STALL_MOVES_PER_SECTION` x sections
  without a new best. A single run reaches tiny's 5-slot optimum for every
  seed; the 4-slot optimum needs several runs (`solve.ts`). A repair
  check costs about 27 times a search check, so repair has its own budget.
  M4: an optional `penalty` joins the soft cost everywhere (start total,
  each move's change, which sections count as conflicted); its `cost` is
  then real + penalty. Without one, output is byte-for-byte as before
  (checked on 24 cases).
- **`src/compare/diffSchedules.ts`** (M4): `differs(a, b)` (the one
  definition of a different section: new slot or instructor, or placed in
  only one; rooms alone don't count) and `diffSchedules(a, b, problem)`
  (`changes`: every section whose value changed, rooms included, in
  Sections order, with both values; `different`: how many `differs`
  counts). Hand-worked: tiny's two references are 3 apart.
- **`src/solver/diversity.ts`** (M4): `DiversityPenalty` (section, value)
  -> number, `NO_PENALTY`, and `diversityPenalty(earlier, weight)`: the
  weight for a section placed where some earlier option had it (by
  `differs`), once however many it repeats. Agrees with `diffSchedules`
  on random schedule pairs.
- **`src/solver/solveMany.ts`** (M4): `minimumDifferent(sections)` (10%,
  rounded up, at least 1; integer arithmetic) and `solveMany(problem, {
  count, seed, ...solve options })`: solves in order from seed, seed + 1,
  ..., each after the first with a penalty against the options kept so
  far; discards a result closer than the minimum to any kept option;
  stops at `count` options or 2 x `count` solves; ranks by real cost
  (stable); returns `options` (each a full `SolveResult` plus `seed` and
  `differsFromFirst`), `solves`, `discarded` and a plain-language
  `shortfall` (null when there are enough). Tested on tiny, EWU fall,
  `impossible.json` (discards and re-ranking happen there) and two
  one-section problems (exactly two schedules; only room changes
  possible); same base seed => identical batch. M5: an `onOption`
  callback hears each kept option as it is finished, and `rankOptions`
  ranks any list of kept options (used when the admin stops).
- **`src/worker/`** (M5): `runBatch.ts` (`BatchRequest` = validated input
  with the admin's priorities, count, seed; posts an `option` message per
  kept option, then `done`; Node-tested), `solver.worker.ts` (the Web
  Worker hookup only) and `solverClient.ts` (`SolverClient`; the real
  `workerSolver` starts one module worker per batch, ends it when the
  batch is done, fails or is stopped, drops messages that arrive after a
  stop, and turns a worker error into a `failed` message). Vite bundles
  the worker as its own file under the site's base path.
- **`src/ui/`** (M5): logic in plain `.ts` files tested in Node,
  components kept thin and tested in jsdom.
  - `App.tsx`: the wizard. One pane per step under a sticky
    Previous/Next bar; loading moves on to Review, Solve to Results; Next
    on Load always loads the sample shown, like Load sample (it keeps
    the sample choice for this; the programmer asked for it after the
    live check, for flipping between samples in a demo); all
    panes stay mounted (hidden), so going back keeps everything; a new
    file stops a running batch and gets a fresh Review (`key`). Takes the
    `SolverClient` as a prop (tests pass a fake). Shows progress, Stop and
    failures.
  - `LoadStep.tsx` + `inputSources.ts`: `BUNDLED_SAMPLES` (tiny, the
    three EWU terms with their published timetables, impossible),
    `parseInputFile` (never throws), `templateHref` (tiny.json as a
    download).
  - `ReviewStep.tsx` + `review.ts`: errors (block Solve) and notes,
    `PRIORITY_ROWS` (plain names for the six soft rules), number of
    options (1-10) and seed (0-999999) via `readWholeNumber`,
    `batchRequest`, and `reviewPairs` (pairs of courses offered this
    term, heaviest first; EWU fall: 903 of 13,530).
  - `ResultsStep.tsx` + `results.ts`: `summaryRows` (hard violations,
    each rule's raw cost or off, weighted total, "Differs from #1" and
    "Differs from published"), `timetable` (days x start times, filters,
    changed marks against a published timetable), `offeredCourses`,
    `progressText`, `stoppedResults` and `scoreSchedule` (a schedule the
    solver did not make, scored like an option).
- **`src/solver/limits.ts`:** `SEARCH_TARGET_SECONDS` and
  `REPAIR_TARGET_SECONDS` (5 each; `TARGET_SECONDS_PER_OPTION` = 10),
  `SEARCH_CHECK_BUDGET` (7,000,000: 1.79 million checks/s measured on
  battery 2026-12-01 x 5 s x 0.8), `REPAIR_CHECK_BUDGET` (260,000: 66,000
  checks/s measured on battery 2026-12-07 x 5 s x 0.8), `REPAIR_RUNS` (4),
  `REPAIR_STALL_MOVES_PER_SECTION` (10), `REPAIR_WALK_CHANCE` (0.3); each
  comment says how it was measured or chosen and how to re-measure;
  `RESTART_FIRST_ATTEMPT_CHECKS` (100,000: about twice a clean EWU pass),
  `RESTART_GROWTH` (1.5), `PRIORITY_WEIGHTS` (Off 0, Low 1, Medium 5,
  High 20), `SOFT_COST_EPSILON` (1e-9); M4: `DIVERSITY_WEIGHT` (1, with
  the measurement table), `OPTION_MIN_DIFFERENCE_PERCENT` (10),
  `OPTION_SOLVES_PER_OPTION` (2).
- **`src/checker/checkSchedule.ts`:** an `"unscheduled"` violation per
  unplaced section, then every hard constraint's `check()`, then every soft
  constraint's `check()` (unweighted; rules set to Off are skipped). Never
  uses localCost or solver state. No `kind: "hard"` violation = valid.
- **`src/testing/`** (shared test helpers, excluded from coverage):
  `catalog.ts` (builders, ENG and BCHM fixtures), `validation.ts`
  (`emptyLog`, `run`, `ids`), `problem.ts` (`tinyInput`,
  `tinyProblem(edit?)`, `tinyReference(name)`, `changed`, `hardOnly`, and
  for the real department `ewuInput(term)`, `ewuReference(term)`; for
  invariant tests `richTinyProblem()`, `randomSchedule`, `shaken`),
  `options.ts` (M5: `keptOption`, and `tinyOptions`: three hand-made
  options from tiny's reference schedules, so every number in the
  Results tests can be checked on paper).
- **Samples and docs:** `samples/tiny.json` (the ENG pathway dataset) and
  `samples/tiny.expected.json` (blocked slots, depths, the tie-break
  course order, all 36 pairs, two reference schedules with time-based slot
  ids); `samples/ewu-catalog.json` plus `ewu-fall-2025` and
  `ewu-winter-2026` and `ewu-spring-2026` (a real department: shared catalogue, each term's tabs,
  and the timetable it published); `samples/impossible.json` and
  `impossible.expected.json` (tiny over-constrained: 2 usable slots and
  ENG 101 at 100 students; hand-worked minimum hard cost 3);
  `docs/PLAN.md`;
  `docs/examples/eng-pathway.md`; `docs/examples/ewu-2025-26.md`.
- **End-to-end checks:** validateInput -> buildPrereqGraph ->
  takeTogetherPairs reproduces `tiny.expected.json`; broken copies of
  tiny.json are checked for exact admin-facing messages; the checker finds
  zero violations in both reference schedules. Real data: the EWU
  catalogue validates and gives hand-worked depths; its own source
  mistakes, put back, give one message each; the checker finds zero
  violations in the department's published fall, winter and spring timetables, and
  catches a deliberately broken copy. Over-constrained input
  (`impossible.json`) validates cleanly and solves, without crashing, to
  exactly its minimum hard cost, with every problem listed.

### Known Issues

- **`findCycle` reports only the first loop.** An admin with two separate
  loops sees the second after fixing the first. Revisit if real catalogs
  make that painful.
- **Missing ids throw** (`mustGet` in `src/util/maps.ts`), and
  `buildPrereqGraph` throws on a loop. Both are alarms for bugs, not user
  errors: validation catches unknown ids and loops first, and schedules
  are trusted to use known ids.
- **Whether one solver attempt finishes depends on the seed and the data.**
  Adding spring to the shared catalogue changed which fall and winter seeds
  get trapped. Tests therefore promise completion on real data only with
  restarts, over many seeds; single-seed EWU outcomes are never asserted.
- **Comparing search methods by checks alone is unfair** (M7): a forward-
  checking step costs about a thousand cheap checks, so under the same
  check budget it gets far fewer steps than plain backtracking. M7's
  experiment must compare time as well as checks.
- **An option's repair trace shows the steered cost** (M4): with a
  diversity penalty, each `repair` event's "cost a -> b" includes the
  penalty, not only the real cost. The M5 UI shows only pruning's
  summary (in "why here?"); label or split it when the trace CSV is
  written (M6).
- **The real Web Worker is not run by any test** (M5): Node and jsdom
  have no Worker, so `solverClient.test.ts` uses a stand-in class and
  the App tests a fake client. The programmer's end-to-end check, locally
  and live, is the proof; repeat it after changing the worker hookup.
- **Stop loses the option being built** (M5): a worker cannot pause, so
  Stop keeps only the options already finished.
- **A test run can fail in every file at once** with "Cannot read
  properties of undefined (reading 'config')", even in untouched files;
  seen 2026-12-08, likely another Vitest process (e.g. the editor's)
  running while files changed. Rerunning passes.
- **Untested: `solve` keeps the run with the best real + penalty cost**
  (M4), not the best real cost. No small case was found where the two
  choices differ; the rule is in `solve`'s doc comment.

### Decisions Made

- **Input validation: hand-written, no schema library.** `validateInput.ts`
  checks the input directly and produces the plain-language, tab-and-row
  messages. Zod was rejected as clunky for this. A later tool will generate
  spreadsheets in the accepted format; its output is treated like internal
  data, so friendly messages for hand-edited sheets matter more than schema
  machinery.
- **Coverage is enforced.** 80% on statements, branches, functions, and
  lines, measured over all of `src/` (see Testing Philosophy).
- **No HOMEWORK-MANIFESTO.md.** Intentional; see Code Authorship.
- **The programmer makes all commits.** A commit is their approval of the
  work. Agents say when a commit point is reached and never commit.
- **Ids are plain strings** (`type CourseId = string`), not branded types.
  The compiler will not catch a CourseId passed as a SectionId; tests do.
- **Time slots are identified by their time** (`MWF 09:00-09:50`), built by
  validation; the TimeSlots tab has no `id` column. Days are `M T W R F S U`
  (R Thursday, S Saturday, U Sunday). End times are exclusive. Instructor
  slot lists may use the short form `MWF 09:00` when unambiguous.
- **Levels are 0-5** (0 not given, 1 Freshman ... 5 Graduate) with a depth
  floor of `max(level - 1, 0)` (`depthFloor` in `prereqGraph.ts`).
- **Coreqs share one graph node** (union of prerequisites, one depth, one
  component). TakeTogether groups do NOT merge nodes.
- **Room types are features; `Rooms.restrictedTo`** (comma list of courses,
  blank = open) limits special rooms to listed courses, enforced by a new
  hard constraint `roomRestriction.ts`. Feature names are trimmed and
  lowercased.
- **`Violation.cost` is unweighted**; `cost.ts` applies Settings priorities
  (M3). Settings rows left out get PLAN's defaults, shown in Review.
- **Stretch, not core:** a Defaults tab for university-wide assumptions,
  and a `coreqProximity` soft constraint (orchestra rehearsals are a
  counterexample to "labs sit near lectures"; the EWU data has 17 of 33
  labs at their lecture's hour on the other days, the rest as one-day
  blocks).
- **Real department samples (`samples/ewu-*`, 2025-26).** Details and
  reasons in `docs/examples/ewu-2025-26.md`. Decisions:
  - Source PDFs stay off git (`samples/real_sample-ewu_spring_2026/`,
    gitignored), with `instructor-key.txt`. Committed JSON uses instructor
    codes `I01`... numbered by first appearance (fall, winter, spring), so
    spring adds codes without renumbering.
  - One shared `ewu-catalog.json` (catalog tabs) plus one file per term
    (Sections, ConflictGroups, Settings), merged by `ewuInput(term)`.
  - A stacked 4xx/5xx pair is one section under the 4xx course.
  - Labs: a `coreq` row with their lecture, and one ConflictGroups pair
    per (lecture section, lab section), so sections of one lab may overlap.
  - Campus is a room feature (`cheney`, `spokane`) each section requires.
  - Level from the course number. MATH 114 (named but not in the
    catalogue) is added with no sections; APE (an exam) is dropped, since
    MATH 114 already shows a never-offered prerequisite node.
  - Stand-ins: capacity 40, enrollment 30, every slot prime time,
    `maxSections` = most taught in any term, no availability data.
  - The JSON files are the source of truth; the extraction script was a
    one-off and is not committed.
- **Shared test fixtures live in `src/testing/catalog.ts`** (builders, ENG
  and BCHM fixtures). Oracle expectations stay in the test that checks them.
- **Pair reasons hold only the "why"** (e.g. "ENG 302 requires ENG 101 via
  ENG 201, ENG 301"); class and weight are separate fields and the UI
  builds PLAN's full line. "Via" uses the LONGEST route so both
  prerequisite styles give the same text; equal-length ties go
  alphabetically.
- **Tests import sample JSON directly** (`resolveJsonModule` in
  `tsconfig.app.json`) rather than reading files with `node:fs`.
- **`Problem` lives in `model/types.ts`**, not `io/`, so the solver core
  (`constraints/`, `solver/`, `checker/`) never imports from the input
  layer. It holds only what the current milestone uses: M2 added only
  `depthOf` (not the whole prerequisite graph); course pairs join in M3.
- **`check()` vs `localCost()` data rule:** `check()` uses only
  `problem.input` and the id lookups, computing anything else the obvious
  way (e.g. `weeklyTimesOverlap` on the two slots); `localCost()` may use
  the precomputed tables (`overlapping`, `conflictGroupsOf`, ...). A table built
  wrong then makes the two disagree, which the M3 agreement test catches,
  instead of hiding in both.
- **Problem tables have every id as a key** (`overlapping`,
  `conflictGroupsOf`, `depthOf`, `pairWeight`, `sectionCount`), possibly
  with an empty value, so lookups need no "missing" check.
- **Generic Map helpers live in `src/util/maps.ts`** (`mustGet`, `addTo`),
  not in any domain file, since model, io and constraint code all use them.
- **Constraints:**
  - The `Constraint` interface and the factories live in
    `constraints/constraint.ts`; the `HARD_CONSTRAINTS` list lives in
    `constraints/hardConstraints.ts`, because listing the constraints in
    constraint.ts would make it and every `hard/*.ts` import each other.
    Each `hard/*.ts` exports one constraint object.
  - **localCost contract:** the total cost of the violations that would
    involve the section at that value, with every other section where the
    schedule has it (the section's own entry ignored). **Agreement rule
    (M3 test):** sum of localCost over placed sections = sum over check()
    violations of cost x number of sections named.
  - **Cost units:** every hard violation costs 1, except
    `instructorMaxLoad`, which costs the number of sections over the limit.
    `cost.ts` scales hard far above soft (M3).
  - **Unscheduled sections:** constraints look only at placed sections;
    the checker reports each section with no value as a hard violation
    (`constraint: "unscheduled"`, cost 1).
  - **Unary constraints use the `unaryHardConstraint` factory**: each file
    writes only `problemWith(section, value, problem)`, returning the
    admin-facing message or null. check and localCost ask the same
    question, so their agreement is automatic; correctness rests on each
    constraint's own tests.
  - **Binary constraints use the `pairHardConstraint` factory**: each file
    writes only a symmetric `problemWithPair(a, b, problem)`, asked only
    about pairs whose slots overlap. check() tests overlap with
    `weeklyTimesOverlap`; localCost() uses the `overlapping` table. One
    violation (cost 1) per clashing pair, naming both sections, even if
    the pair shares several conflict groups.
  - **Pins are enforced by `instructorQualified`**: a pinned section must
    have exactly its pin (who counts as qualified); an unpinned one needs
    an instructor the Qualifications tab lists for its course. PLAN lists
    no separate pin rule, and the checker must catch an ignored pin.
  - **Unavailability is judged by time**: an instructor is unavailable for
    any slot that overlaps one of their unavailable slots, not just that
    exact slot id.
  - **Schedule ids are trusted** (schedules come from the solver or test
    files, not admins): an unknown id is a bug and fails loudly (`mustGet`).
- **Validation layout:** `model/weeklyTime.ts` (clock, days, slot ids and
  slot references; in `model/` because constraint messages need slot ids
  too), `io/cells.ts` (reads one cell), `io/tabs.ts` (reads tabs and rows;
  messages and shared readers), `io/validateCatalog.ts` and
  `io/validateTerm.ts` (one checker per tab, split the way PLAN splits
  catalog from this term), and `io/validateInput.ts` (only the entry
  point). Imports flow one way: validateInput -> validateCatalog/Term ->
  tabs -> cells; a separate tabs.ts avoids a circular import. Built in 10
  test-first pieces: weeklyTime, cells, skeleton + `ValidInput` type,
  TimeSlots/Blackouts/Courses, Prerequisites, TakeTogether/Rooms,
  Instructors/Qualifications, Sections, ConflictGroups/Settings and the
  `validateInput` entry point, tiny.json and broken copies.
- **Validation rules:**
  - Messages give the spreadsheet row (header = row 1, first data row = row 2).
  - Report every problem, not just the first; a cross-reference is skipped
    when its row already failed, so one typo does not cascade.
  - Day letters are accepted in any order and case and normalized
    (`wmf` -> `MWF`); unknown or repeated letters are errors.
  - Results carry non-blocking notes alongside errors (e.g. a Settings row
    left out, filled with its default).
  - A blank Prerequisites `type` is an error ("every cell is explicit").
  - A TakeTogether or ConflictGroups group with one member is an error.
  - A pinned instructor need not be on the Qualifications tab.
  - Cells may arrive as text or numbers; readers accept both.
  - **Cross-tab cascades: remember dropped ids (option a, done).** A row
    dropped for a non-id problem (e.g. a Courses row with a bad level)
    still counts as "on the tab", so references to its id elsewhere stay
    quiet; the admin sees only the real problem. The prerequisite loop
    check must then skip rows that mention a dropped course, because
    `findCycle` throws on ids it does not know. Rejected: skipping all
    reference checks against a tab with errors (hides real typos).

#### Solver decisions (M2)

**M2 decisions** (the programmer's, 2026-12-01, all as the agent
recommended; the design is written into PLAN.md, "Solver pipeline" and
"Transparency"):
- **Budget in checks**, never time, for determinism (amended from "steps"
  the same day). A check is one test of one value: trying it, or forward
  checking re-testing it. Unlike steps, checks track running time at any
  problem size. Steps stay the trace's unit. A wall-clock limit is only a
  safety net in the worker (M5). (Amended 2026-12-08: no time limit at
  all; the admin stops the worker (M5), and a check-in banner is a
  stretch item.)
- **Target: about 10 seconds per option** on the benchmark machine (on
  battery, worst case). M3 split it 5 s search + 5 s repair, each with
  its own budget = target x measured checks per second x 0.8: search
  7,000,000, repair 260,000 (see `limits.ts`).
- **Tunable numbers live in `src/solver/limits.ts`** (created at build
  step 5): the check budget, the target time it comes from, and later the
  check-in banner's threshold, if built (was: safety-net time), and M4's
  option-difference threshold. Each
  with a comment on what it controls and how it was chosen. No magic
  numbers inside solver code.
- **Value order:** PLAN's rule with a scoring function as a parameter;
  in M2 every score is 0, so the order is a seeded shuffle.
- **Degree:** the number of other sections a section could clash with
  (shared conflict group, possible room or possible instructor, with some
  possible slots overlapping), computed once after pruning.
- **Domains:** a fixed list of pruned values per section; live domains
  are lists of positions in it, copied on each assignment (no undo log).
- **Forward checking:** binary constraints plus `instructorMaxLoad`,
  through the constraints' own `localCost`.
- **Pruning the plain way:** every combination against every unary
  constraint; a removed value counts under the first constraint it breaks.
- **Trace:** one `prune` event per section and constraint with a `count`;
  one event per assignment and backtrack; FC removals not logged singly.
- **M7 switches now:** forward checking and MRV can each be turned off.
- **Out of budget / exhausted:** the partial schedule with the most
  sections placed, with a status (`complete`, `outOfBudget`, `exhausted`).
- **Restarts (decided 2026-12-01, after real data):** forward checking
  alone gets trapped on many EWU attempts, so the search runs in
  restarts (`solver/restarts.ts`, caps growing by half, seeds from the
  option's RNG). Stronger propagation (instructor capacity, the "naked
  pairs" idea) is a stretch item, to be measured against restarts in M7.
- **Depth:** a `depthOf` map in `Problem`, nothing more.
- **`solve.ts` result:** schedule, status, checks and steps used, unplaceable sections,
  trace, and violations from `checkSchedule`.

**Benchmark machine:** the programmer's laptop, which is also the
development machine: Intel i5-1334U (2 performance + 8 efficiency cores,
12 threads, 1.3 GHz base), 16 GB RAM, no GPU. Deliberately budget-class.
The solver is single-threaded JavaScript, so one core's speed is what
matters. The check budgets must leave a comfortable run time on this
laptop; measured, not guessed (search 2026-12-01, repair 2026-12-07).

#### Solver decisions (M3)

The programmer's, 2026-12-07, all as the agent recommended; the design is
written into PLAN.md ("Soft constraints", the interface notes, "Solver
pipeline", "Transparency").
- **Remove `problem.qualified` and `problem.blockedBy`** (unused; soft
  unary rules go through the factory too).
- **Schedules compare in order:** total hard cost first, weighted soft
  cost only on a tie. No big multiplier; M4 ranks options the same way.
- **What each soft rule counts:** PLAN's table (primeTime, blackoutAvoid
  and sectionSpread cost 1; instructorPreference by exact slot, never for
  an instructor with no preferences; roomFit the empty-seat fraction;
  takeTogetherOverlap one violation per overlapping section pair, cost
  weight / (|A| x |B|)).
- **The checker reports soft violations,** unweighted, skipping `Off`
  rules. Tests that said "zero violations" on schedules with soft costs
  become "zero hard violations".
- **Factories generalized** (kind, and a cost other than 1 for soft
  rules); the hard factories become one-line wrappers.
- **Value order:** only a restart run's first attempt orders by soft cost;
  later attempts shuffle, so restarts still escape traps. Confirmed by
  measurement (EWU, 20 seeds per term, single attempts): soft ordering
  finishes as often or slightly more (winter 11 vs 9, spring 8 vs 6), costs
  about 3% more checks, and lowers the median soft cost by 26-41%.
  Scoring a value counts as a check.
- **minConflicts:** seeded-random conflicted section (hard first), best
  value in its pruned domain by (hard, soft), sideways moves allowed; the
  improvement phase never adds hard cost; stops at zero cost, its budget,
  or `REPAIR_STALL_MOVES_PER_SECTION` x sections without a new best (per
  section, decided in piece 8); one `repair` event per move; unplaceable
  sections stay unscheduled.
- **Local minima (decided after measuring, piece 8):** a walk
  (`REPAIR_WALK_CHANCE` 0.3: sometimes pick any section, not only
  conflicted ones) and `REPAIR_RUNS` (4) search-then-repair runs in
  `solve.ts`, keeping the best. Together: 0 of 100 tiny cases stuck
  (without: 7/50 and 18/50).
- **Two budgets, not one** (option a): 10 s per option = 5 s search + 5 s
  repair, each with its own measured check budget, because a repair check
  costs about 27 times a search check.
- **`samples/impossible.json`:** tiny with 2 usable slots and ENG 101 at
  100 students; hand-worked minimum hard cost 3.

#### Solver decisions (M4)

The programmer's, 2026-12-08, all as the agent recommended; the design is
written into PLAN.md ("Multiple results").
- **A different section = a new slot or instructor** (or placed in only
  one option); room-only changes don't count, because EWU's rooms are
  interchangeable stand-ins and counting them made nearly every section
  "differ". One function (`differs`) for the penalty, the 10% rule and
  "Differs from #1".
- **The penalty is 1 per repeated section** (`DIVERSITY_WEIGHT`), charged
  once however many options a section repeats. PLAN's "always lower than
  any Medium/High rule" holds per whole violation only (soft costs come in
  fractions). Measured: it takes options near the most they can differ,
  with real soft cost moving only within seed noise; 5 added about one
  section more.
- **The penalty steers, it is not a rule:** never in the checker, an
  option's reported cost, ranking or Results table; inside a solve it is
  part of what the search orders by, the repair minimizes, and the runs
  are compared by.
- **Seeds from a running counter:** a batch's solves use the base seed,
  then base + 1, base + 2, ..., kept or discarded (PLAN's `s + k` skipped
  `s + 1` and collided with retries).
- **10% against every kept option**, rounded up, at least 1; discarded
  results don't join the penalty. Kept at 10% (never binds on EWU).
- **Budgets:** each solve keeps its own 5 s + 5 s; at most 2N solves per
  batch.
- **Ranking:** by real cost, ties in build order; "Differs from #1" against
  the option ranked first; options with hard violations are kept.
- **Progress reporting** waits for the worker (done in M5: `onOption`).
- **Vitest `testTimeout: 30_000`** project-wide instead of per-test
  timeouts.

#### UI decisions (M5)

The programmer's, 2026-12-08, all as the agent recommended unless noted.
- **MVP scope:** enough to use and demo the whole solver end to end; tidy
  formatting deferred (the programmer: "it can look like crap"), but
  anything the admin adjusts (priorities, number of options, seed) is
  core.
- **Hosting:** GitHub Pages via Actions (`deploy.yml`, on a push to
  `main`); the programmer's own domain later, by a CNAME subdomain (then
  `base` becomes `/`).
- **No router or state library:** `App` holds the loaded file, the batch
  (running, finished or failed) and the options kept so far.
- **Load before M6:** JSON in the samples' shape, bundled samples, and
  tiny.json as the template; no drag-and-drop.
- **Review:** errors remove the Solve button; course pairs only for
  courses offered this term, heaviest first, in a collapsed section;
  options 1-10 (default 3), seed 0-999999 (default 1); Solve off while a
  batch runs.
- **Results:** grid rows are start times, not slots; why-here comes from
  the option's own trace; violations hard in full, soft collapsed.
- **Stop, not the check-in banner:** the banner moved to stretch to keep
  the UI minimal; Stop keeps the finished options, ranked.
- **One worker per batch**, ended on done, failure or Stop; messages
  after a stop are dropped by the client.
- **Added for the demo** (the programmer's request after the MVP worked,
  options chosen by the programmer): one pane per step with Previous/Next,
  auto-advancing on load and Solve; the EWU samples' published timetables
  scored like options, with a summary row, "Differs from published" and
  `*` marks on changed sections.

### Open Decisions

- **Unscheduled vs. a hard clash (M3, decision 3; revisit):** both cost 1
  for now, so repair may trade one for the other. Making an unscheduled
  section cost more may give better best-effort schedules; decide once
  minConflicts has run on real and impossible data. M4 did not need it
  (ranking uses total hard cost, the same way repair does).
- **Spreadsheet library (M6):** SheetJS vs. ExcelJS; CSV is the fallback.
- **Option difference threshold:** kept at 10% in M4; plain reseeds are
  already 17-67% apart on EWU, so it guards small or tight problems
  (`impossible.json` does discard). Revisit on `samples/department` (M6).

### Planned Features
- See [../ROADMAP.md](../ROADMAP.md) for the full milestone breakdown

### Test Files Location
See [FILE-ORGANIZATION.md](FILE-ORGANIZATION.md) for test paths and naming conventions.

## Commands You Should Know

```bash
# Development
npm run dev              # Local dev server (Vite)
npm run test:watch       # Auto-run tests (use this during coding!)
npm test                 # Run all tests once
npm run test:coverage    # Run all tests with coverage (fails below 80%)
npx vitest run src/model # Run the tests in one folder

# Quality checks before committing
npm run test:coverage && npm run lint && npm run build

# Other
npm run preview          # Serve the production build locally
```

There is no CLI. The app runs in the browser (`npm run dev`, then
http://localhost:5173/UniversityScheduleSolver/; live at
https://akivagrayadva.github.io/UniversityScheduleSolver/).

## Current Phase Goals

**Milestone 5 (user interface) is built** (2026-12-08). Every built M5
box in ROADMAP.md is checked; the last box is the programmer's end-to-end
check (EWU spring, 3 options, locally and on the live site). If it finds
a problem, fix that first. The M5 decisions are under Decisions Made,
"UI decisions (M5)"; what was built is under What Works (`src/worker/`,
`src/ui/`, `src/trace/whyHere.ts`).

**Milestone 6 - Spreadsheet I/O and release.** Full checklist in
[../ROADMAP.md](../ROADMAP.md#m6-spreadsheet-io-and-release-day-6).
**Start M6 with a planning step** (PROMPT-QUICK-REF, "Milestone Start").

Already in place for M6:
- The JSON samples have the shape the workbook reader must produce (one
  key per tab, each a list of rows), and `validateInput` takes it as is;
  the Load step already reads JSON through `parseInputFile`, so a
  workbook reader slots in beside it.
- Each Results option carries its schedule, violations and full trace,
  ready for the workbook and CSV downloads.

To settle in the M6 planning step:
- **Spreadsheet library:** SheetJS vs. ExcelJS (Open Decisions); CSV is
  the fallback.
- **The trace CSV's repair costs** include the diversity penalty (Known
  Issues): label or split them.
- **A published-timetable tab** in the workbook format, so uploaded
  files can be compared like the EWU samples (optional; M5 added the
  comparison for the bundled samples only).
- **`samples/department`** (~200 sections, generated): also the place to
  revisit the 10% option-difference rule and the solve time per option.

## Common Pitfalls to Avoid

### DON'T:
- Skip tests because "it's just a small change"
- Import React or DOM APIs into the solver core
- Let raw input past `validateInput.ts`
- Use `Math.random()` (use `src/util/rng.ts`)
- Compute pair classes from directly-listed prerequisites instead of ancestor sets and depths
- Let a course stand in for a section, or vice versa
- Write code without reading existing patterns first
- Include emojis in any code or documentation
- Create new files when editing existing ones would work
- **Create files in root directory** (see FILE-ORGANIZATION.md)
- Pull in conventions from `.claude/Sample TS Project/`

### DO:
- Run `npm run test:watch` while coding
- Read the relevant section of PLAN.md before starting a file
- Read similar existing code first
- Use characters from the 128 standard ASCII characters
- Ask clarifying questions before big changes
- Update tests when changing behavior
- Keep functions small and focused
- Tick the box in ROADMAP.md when an item is done

## Documentation

- [../docs/PLAN.md](../docs/PLAN.md) - **How it works** (design)
- [../ROADMAP.md](../ROADMAP.md) - **What to build** (milestones, progress)
- [../docs/examples/eng-pathway.md](../docs/examples/eng-pathway.md) - **Hand-worked test oracle** for take-together pairs
- [../docs/examples/ewu-2025-26.md](../docs/examples/ewu-2025-26.md) - **Real department reference case** (sources, modeling choices, stand-ins)
- [../samples/README.md](../samples/README.md) - **Sample datasets** and what each one tests
- [FILE-ORGANIZATION.md](FILE-ORGANIZATION.md) - **Where to put files** (mandatory)
- [PROMPT-QUICK-REF.md](PROMPT-QUICK-REF.md) - **Copy-paste prompts** for the programmer
- `session-summaries/` - **One summary per session**, including who wrote what

## Key Architectural Decisions

Short versions; the full reasoning is in PLAN.md.

### Why CSP and not machine learning?
Every decision must be explainable and checkable by hand. No training data,
nothing tied to one university.

### Why no server or storage?
The data never leaves the admin's machine: file in, file out. That also
makes hosting a static site.

### Why does every constraint have both `check()` and `localCost()`?
Local search tries thousands of moves. Re-scoring the whole schedule per
move is O(n^2); `localCost` only looks at the moved section (O(n)). A test
keeps the two in agreement.

### Why build the checker before the solver?
It is the independent proof that a schedule is valid, and the main testing
tool for everything the solver does.

### Why JSON samples first?
The samples use the same shape the workbook reader will produce, so the
whole solver can be built and tested before any spreadsheet or UI code
exists.

### Why several options instead of one answer?
The output goes to a department meeting, not straight into use. Real
alternatives are more useful than a single take-it-or-leave-it schedule.

### Why enforce coverage?
A failing threshold is smoke: it points at code with a missing or broken
test before anyone has to notice the bug. That keeps the codebase easy to
maintain and hard to break, which matters more in a hybrid workflow where
not every line was written by the person maintaining it.

### Why hand-written validation instead of a schema library?
The error messages are the product: a non-expert admin needs "Sections row
14: instructor 'Dr. Smth' is not on the Instructors tab", not a schema path.
Writing the checks directly keeps those messages simple to produce.

## Session Checklist

At the start of each session, verify:
- [ ] Read this file (PROJECT-CONTEXT.md)
- [ ] Read [../ROADMAP.md](../ROADMAP.md) - Know what to build
- [ ] Run `npm test` to confirm baseline
- [ ] Check git status and branch for uncommitted changes
- [ ] Identify current milestone and next item from the roadmap

Before ending session:
- [ ] All tests pass and coverage is at or above 80% (`npm run test:coverage`)
- [ ] Lint is clean (`npm run lint`)
- [ ] No build or type errors (`npm run build`)
- [ ] ROADMAP.md boxes and "Current Project State" above reflect what was done
- [ ] Session summary written in `session-summaries/`, noting which code the
      agent wrote, which the programmer wrote, and anything the programmer
      wants walked through again
