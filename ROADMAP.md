# Roadmap

Progress tracker for Course Correction. The design behind each
item is in [docs/PLAN.md](docs/PLAN.md).

**Status:** Milestones 0-5 done; Milestone 6 (spreadsheet I/O) next. Target: core done in about a week.
Day labels are a guide, not a contract. If a day slips, the next stretch
item is what gets dropped, never a core one.

## M0: Scaffold *(day 1, morning)*

- [x] Vite + React + TypeScript project
- [x] Vitest + oxlint wired up (`npm test`, `npm run lint`)
- [x] Seeded RNG (`src/util/rng.ts`) with tests
- [x] Design plan (`docs/PLAN.md`)
- [x] Hand-worked pathway example (`docs/examples/eng-pathway.md`)
- [x] `samples/tiny.json`: the ENG pathway example as a dataset (JSON, same shape the workbook reader will produce), with `tiny.expected.json`

## M1: Data model and checker *(days 1-2)*

- [x] `model/types.ts`: Course, Section (kept separate), TimeSlot, Blackout, Room, Instructor, Qualification, ConflictGroup, Prerequisite, TakeTogetherGroup, Settings, Schedule, Violation
- [x] `model/slotOverlap.ts`: slot-vs-slot and slot-vs-blackout overlap (shared day + overlapping times)
- [x] `model/prereqGraph.ts`: graph over the whole catalog, cycle detection, ancestor sets, depth (longest chain with `level` floor), components
- [x] `model/takeTogetherPairs.ts`: classify course pairs (explicit / sequential / take-together / neutral) with weights and reasons
- [x] Pathway tests: reproduce the `eng-pathway.md` matrix exactly, from both full-chain and most-recent-only prerequisites; level-floor case
- [x] `io/validateInput.ts`: plain-language errors with tab + row numbers (unknown courses, prerequisite cycles, bad times)
- [x] `io/buildProblem.ts`: validated input -> CSP problem
- [x] All hard constraints in `constraints/hard/` (one file each, including `blackoutNever`), each with `check` and `localCost`
- [x] `checker/checkSchedule.ts`: re-verification of any schedule using `check()` only
- [x] Checker tests against `samples/tiny` (both valid and deliberately broken schedules)

## M2: Core solver, hard constraints only *(day 3)*

- [x] `trace/trace.ts`: structured trace events
- [x] `solver/prune.ts`: node consistency, unplaceable-section reporting
- [x] `solver/ordering.ts`: sections: MRV, deepest course first, degree, course id; values: lowest soft cost, seeded tie-break
- [x] `solver/backtrack.ts`: backtracking + forward checking under a budget
- [x] `solver/restarts.ts`: restarts with growing check caps (on real data many single attempts get trapped)
- [x] `solver/solve.ts`: single-run orchestrator
- [x] Solves `samples/tiny`; checker confirms zero hard violations
- [x] Real department reference case: `samples/ewu-*` (2025-26 catalogue; the published fall, winter and spring timetables pass the checker), worked in `docs/examples/ewu-2025-26.md`
- [x] Solves `samples/ewu-spring-2026`; checker confirms zero hard violations (seeds 1-10, with restarts)

## M3: Soft constraints and repair *(day 4, morning)*

- [x] Soft constraints in `constraints/soft/` (prime time, blackout avoid, instructor preference, room fit, section spread)
- [x] `constraints/soft/takeTogetherOverlap.ts`: weight x fractional section overlap per take-together pair
- [x] Test: the `localCost` terms add up to the same total as `check()` for every constraint
- [x] `solver/cost.ts`: weighted cost (Off/Low/Medium/High -> 0/1/5/20)
- [x] `solver/minConflicts.ts`: soft-cost improvement and over-constrained fallback, using `localCost`
- [x] On `samples/tiny`: cost 0 with 5 slots, cost 1 with 4 slots (matches `eng-pathway.md`)
- [x] `samples/impossible.json`: returns a best-effort schedule with flagged violations, no crash

## M4: Multiple results *(day 4, afternoon)*

- [x] `compare/diffSchedules.ts`: sections that differ between two schedules (a new slot or instructor; rooms alone don't count)
- [x] `solver/diversity.ts`: penalty for repeating earlier options' assignments
- [x] `solver/solveMany.ts`: N distinct options (>=10% different), ranked, each checked and traced
- [x] Deterministic batch: same input + base seed => same options

## M5: User interface *(days 5-6)*

- [x] Solver in a Web Worker with progress ("Building option 2 of 3...") and a Stop button that keeps the options finished so far, ranked
- [x] Step 1: Load (bundled samples, JSON upload, template download; reading a workbook is M6, drag-and-drop is stretch)
- [x] Step 2: Review (validation messages, derived course pairs, priority toggles, number of options, seed)
- [x] Step 3: Results (options summary table, one timetable grid with room/instructor/course filter, violations, "why here?")
- [x] Added for the demo: one pane per step with Previous/Next; the EWU samples compared with the department's published timetable (its own summary row, "Differs from published", changed sections marked in each option's grid)
- [x] End-to-end check by the programmer: EWU spring, 3 options, locally and on the live site (passed 2026-12-09, after one fix: Next on Load now loads the sample shown)

## M6: Spreadsheet I/O and release *(day 6)*

- [ ] Choose `.xlsx` library (SheetJS vs. ExcelJS)
- [ ] `io/readWorkbook.ts`, `io/writeSchedule.ts` (one tab per option + summary tab)
- [ ] Downloadable template workbook with example data
- [ ] Results downloads: one option or all of them (workbook) and the traces (CSV)
- [ ] `samples/department` (~200 sections, produced by a small generator script)
- [x] Deploy as a static site (GitHub Pages): moved to M5 step 0 (`.github/workflows/deploy.yml`, publishes on a push to `main`; live 2026-12-08)

## M7: Class report *(day 7)*

- [ ] Experiment: plain backtracking vs. +forward checking vs. +MRV vs. +min-conflicts
- [ ] Experiment: take-together overlap with the constraint Off vs. High on `samples/department`
- [ ] Write-up

## Stretch (only after all core items are done)

- [ ] Compare view: highlight sections that differ between any two options (M5 already marks each option's changes from the published timetable, with the same `differs`)
- [ ] Check-in banner instead of Stop alone (designed in PLAN.md, "Stopping early"; moved from M5 core to stretch in the M5 plan to keep the UI minimal)
- [ ] Tidy formatting and styling for the UI (M5 is deliberately plain)
- [ ] Drag-and-drop file loading on the Load step
- [ ] Progress within an option (run k of 4), not just option k of N
- [ ] Show the solver's budgets and limits in the UI
- [ ] Full LCV value ordering
- [ ] Explore stronger propagation than forward checking, in the spirit of "naked pairs" from extensions of Norvig's sudoku solver (the programmer recalls roughly 50% faster average solves there; unverified). Here: if k sections can only use the same k room-time places, remove those places from every other section's domain; likewise k sections that only one instructor with k sections left can teach. Measure with the check counts, against forward checking with restarts on the EWU terms. Evidence it would help: on the EWU terms many single attempts are trapped (with forward checking: winter 11 of 20 seeds, spring 14 of 20) because an early choice spends an instructor's last slot that later sections need (e.g. winter: CSCD 210, 211, 240, 330, 330L and CYBR 439crn can only be taught by two instructors with exactly enough slots between them); forward checking only notices once a domain is empty
- [ ] Multi-component courses: optional `component` column on Sections, overlap summed per component pair
- [ ] Experiment: deepest-first ordering vs. plain MRV/degree (search effort and first-solution cost)
- [ ] Experiment: option diversity and cost vs. number of options requested
- [ ] Hand-made working/thinking animation shown while the solver runs (beside the M5 progress text (and the check-in banner, if built), not instead of them; respect the browser's reduce-motion setting)
- [ ] Visual schedule generator: a script (probably Python, run on the admin's own machine, so the data still never leaves it) that draws presentation-ready timetables for one, some or all of the returned options, for department meetings and slides. Natural input: the exported workbook (M6), one tab per option. Decide the language, output formats (image, PDF, slides) and where the script lives (FILE-ORGANIZATION) when it is built
- [ ] Keep-improving mode: when the admin chooses "keep improving" at the check-in banner (stretch, above), extra time buys new search-and-repair runs beyond the check budgets (each run is independent and the best is kept), until stopped; results still posted at run boundaries with the stopping point recorded, so they stay reproducible
- [ ] Weight take-together pairs by real enrollment data
- [ ] Coreq proximity soft constraint (labs near their lecture); first check a real catalog, since some coreqs (orchestra rehearsals) are deliberately far from their course
- [ ] Defaults tab: university-wide assumptions (default slot group, class length, meeting pattern) so routine cells can be left blank; filled-in values shown in Review
