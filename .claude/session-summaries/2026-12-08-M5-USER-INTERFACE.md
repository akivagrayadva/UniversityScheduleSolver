# Session Summary: 2026-12-08 to 2026-12-09, M5 user interface

Branches: `milestone-4`, merged to `main` as PR #6, then `milestone-5`
(merged to `dev`, and `dev` into `main` by PR, for the first deploy).
Commits made by the programmer during the session, in order: `9e9795b
Merge pull request #6`, `7f9e217 m5 game plan`, `bc08828 dev packages`,
`ffcb675 surfacing info to the site`, `8f49441 load files`, `bc565fb
course checker`, `8f2dd45 results and results formatting`, `73ffc82
solver ui`, `ccfd2c5 load and run step`, `9c82808 docs updates`,
`f0e96ee fix load/next button weirdness`. This file, and the ROADMAP and
PROJECT-CONTEXT edits marking M5 complete, are uncommitted at the time
of writing.

## End state

- **Milestone 5 is complete.** Every M5 ROADMAP box is ticked, including
  the programmer's end-to-end check (EWU spring, 3 options, locally and
  on the live site), which passed on 2026-12-09 after one fix.
- **Live:** https://akivagrayadva.github.io/UniversityScheduleSolver/,
  deployed by GitHub Actions on every push to `main`. The repository is
  now public.
- 687 tests pass (55 files). Coverage: 100% statements, branches,
  functions and lines. Lint and build clean; ASCII-only.
- Next: plan Milestone 6, spreadsheet I/O (PROJECT-CONTEXT, Current
  Phase Goals).

## Accomplished

Planned as steps 0-7; the programmer's demo additions and the live-check
fix came after step 6.

0. **Deploy skeleton:** `base: '/UniversityScheduleSolver/'` in
   `vite.config.ts`, and `.github/workflows/deploy.yml` (install, the
   same checks as before a commit, publish `dist/`). Moved from M6 to
   M5 so path problems show up before there is a UI to break.
1. **UI test setup:** jsdom and React Testing Library (dev-only). UI test
   files opt in with `// @vitest-environment jsdom` and call
   `afterEach(cleanup)`; every other test stays in plain Node.
2. **Progress out of the solver:** `solveMany` gets `onOption` (each
   kept option, in build order, never changing the result) and
   `rankOptions` (the ranking, pulled out so Stop ranks the same way);
   `src/worker/runBatch.ts` (options as they are kept, then done); the
   three-line `solver.worker.ts`.
3. **Load:** `src/ui/inputSources.ts` (bundled samples, `parseInputFile`
   that never throws, the template as a data link) and `LoadStep.tsx`.
4. **Review:** `src/ui/review.ts` (course pairs for this term's courses,
   heaviest first; priority rows; range checks; `batchRequest`) and
   `ReviewStep.tsx`. `PRIORITIES` exported from `validateTerm.ts`.
5. **Results:** `src/ui/results.ts` (summary rows, timetable grid, course
   list), `src/trace/whyHere.ts` (why-here sentences from the option's
   own pruning trace), `src/util/format.ts` (display rounding),
   `ResultsStep.tsx`, and `src/testing/options.ts` (tiny's reference
   schedules as three options, checkable on paper).
6. **Progress and Stop:** `src/worker/solverClient.ts` (one worker per
   batch, ended on done, failure or Stop; late messages dropped),
   `progressText`, `stoppedResults`, a fake-solver harness in
   `App.test.tsx`.
7. **Demo additions** (the programmer's request after step 6):
   - one pane per step under a sticky Previous/Next bar, auto-advancing
     on load and Solve;
   - the EWU samples carry the department's published timetable,
     scored like an option (`scoreSchedule`), with a Published row, a
     "Differs from published" column, `*` marks on changed sections and
     "Show published".
8. **Docs:** ROADMAP, PLAN ("User interface", "Stopping early",
   "Against a published timetable"), PROJECT-CONTEXT (What Works, "UI
   decisions (M5)", Known Issues, M6 goals), FILE-ORGANIZATION.
9. **Live-check fix:** Next on Load loads the sample shown, as "Load
   sample" does. The sample choice moved from `LoadStep` up to `App`;
   `sampleInput` in `inputSources.ts` serves both buttons.

## Findings and measurements

- **Published timetables vs. one solver option** (seed 1, the file's own
  priorities, zero hard violations on both sides):

  | Term | Soft cost, published -> solver | Take-together overlap | Sections differing |
  |---|---|---|---|
  | Fall | 3343 -> 1788 | 164 -> 87 | 24 of 46 |
  | Winter | 2704 -> 2261 | 132 -> 110 | 27 of 44 |
  | Spring | 3441 -> 2615 | 169 -> 128 | 28 of 48 |

  By our cost model only; the department weighed things the model does
  not know about.
- **Course pairs:** the EWU catalogue's 165 courses make 13,530 pairs;
  limiting the list to courses offered this term gives 903 for fall and
  36 for tiny.
- **Pruning one EWU term takes 50-80 ms**, so scoring the published
  timetable on the page is cheap.
- **Vite bundles the worker on its own** (`solver.worker-*.js`, about
  22 kB) under the site's base path; it loaded on GitHub Pages on the
  first try.
- **A 3-option EWU batch takes roughly 10-25 s**, which is why Stop
  (rather than the check-in banner) was enough for the MVP.

## Decisions (all the programmer's)

- **MVP scope:** enough to use and demo the whole solver end to end;
  tidy formatting deferred, but anything the admin adjusts is core.
- **All ten M5 planning decisions as recommended** (PROJECT-CONTEXT, "UI
  decisions (M5)"): GitHub Pages now, the programmer's own domain later
  by a CNAME subdomain; Deploy moved into M5 as step 0; the check-in
  banner to stretch with Stop in its place; progress per option; JSON
  and bundled samples before M6; priorities, number of options and seed
  adjustable, budgets not; the summary columns; a plain grid; downloads
  to M6; no router or state library.
- **Made the repository public** (it needed to be for the source to be
  available, and Pages is free that way).
- **The demo additions,** with "Row + grid marks" for the published
  comparison and "Auto-advance" for the panes.
- **Next on Load always loads the sample shown,** not only when nothing
  is loaded, so a demo flips between samples with back, pick, Next. This
  overrode the agent's first version (see below).

## Who wrote what

**Programmer:**
- Every decision above, and both demo-addition ideas (the comparison
  with the human-made timetables, for the professor and other faculty;
  panes to cut the information overload that full traceability brings).
- Turned on GitHub Pages, made the repository public, and did all
  merges, including `dev` into `main` for the first release.
- The end-to-end check, locally and live, and the Next-button report
  that came out of it.
- All commits.

**Agent:**
- All code and tests this session: the deploy workflow and Vite base,
  the UI test setup, `onOption`/`rankOptions`, `runBatch`, the worker
  and `solverClient`, `inputSources`, `review`, `results`, `whyHere`,
  `format`, the four React components, `testing/options.ts`, the
  published comparison, the panes and the Next fix.
- All doc edits, from the programmer's decisions.
- Throwaway measurement scripts in the scratchpad (none in the
  repository).

**Agent slips, caught and fixed in session:**
- **The Next fix was first built the wrong way.** The agent read "load
  the selected sample if it wasn't previously loaded" as "only when
  nothing is loaded", to protect an uploaded file, and the programmer
  wanted Next to load the sample shown every time. Rebuilt test first.
  The agent should have asked instead of choosing, since the request was
  ambiguous and the choice was the programmer's.
- **Ticked the Deploy box before the site was live;** unticked it until
  the programmer confirmed.
- **A wrong assumption in a `runBatch` test:** that with prime time at
  High, tiny's best option avoids its non-prime-time slot. It doesn't
  (MWF 15:00 is needed for zero take-together overlap); replaced with a
  sound claim.
- **Two wrong test expectations in step 5** (the code was right both
  times): pruning counts each combination once, under the first rule it
  breaks, so the 500-student case is all 108 under room size; and the
  room-fit sum is 4.3167, not 4.3417.
- **A planted bug got through in step 5** ("why here?" listing every
  violation); a test asking about a section whose option breaks a rule
  elsewhere now catches it.
- **A test fake used constructor parameter properties,** which
  `erasableSyntaxOnly` forbids; the type check caught it.
- **Non-null assertions (`!`)** and a dead `?? 0` branch crept into new
  code; replaced with a throwing helper and a filter.
- **Stray blank lines** left by two edits; removed.
- **During the Next fix, a test gained an extra Previous click** and
  landed on Load; removed. **A shell command broke on an apostrophe;**
  rerun from a script file.

## Worth walking through again

Ranked by how likely they are to trip up future maintenance:

1. **`App`'s state:** `loaded`, the `Batch` union (running, finished,
   failed), `kept`, and why worker messages use functional updates
   (`setKept((earlier) => ...)`).
2. **`solverClient`'s Stop:** a worker cannot read messages mid-batch,
   so Stop ends it, and the client drops anything already on its way.
   Nothing but the live check runs the real worker; repeat that check
   after touching the hookup.
3. **The panes:** every step stays mounted with `hidden`, so state
   survives going back; `key={loaded.id}` is what starts Review afresh
   on a new load; Next on Load is a load.
4. **`whyHere`:** how the prune event counts become "108 possible
   combinations; 10 passed", and why each combination is counted once.
5. **`scoreSchedule` and the published row:** scoring a schedule the
   solver did not make, with the same checker and priorities.
6. **The test harness:** `fakeSolver`'s `send` wrapped in `act`, and
   why role queries skip hidden panes (`visiblePanes`).

## Next session

Start Milestone 6 with the "Milestone Start" prompt (PROMPT-QUICK-REF).
PROJECT-CONTEXT's Current Phase Goals lists what is in place (the
samples already have the workbook's shape; `parseInputFile` is where a
workbook reader slots in; each option carries its schedule, violations
and trace) and what to settle first: the spreadsheet library (SheetJS
vs. ExcelJS, CSV as fallback), labelling the repair trace's steered
costs in the trace CSV, and an optional published-timetable tab so
uploaded files can be compared too.
