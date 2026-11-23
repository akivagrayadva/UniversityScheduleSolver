# Roadmap

Progress tracker for Course Correction. The design behind each
item is in [docs/PLAN.md](docs/PLAN.md).

**Status:** Milestone 0 in progress.

## M0 — Scaffold

- [x] Vite + React + TypeScript project
- [x] Vitest + oxlint wired up (`npm test`, `npm run lint`)
- [x] Seeded RNG (`src/util/rng.ts`) with tests
- [x] Design plan (`docs/PLAN.md`)
- [ ] `samples/tiny` — ~10 sections, solvable by hand, with its expected solution written out

## M1 — Data model and checker

- [ ] `model/types.ts` — TimeSlot, Room, Instructor, Qualification, Section, ConflictGroup, Settings, Schedule, Violation
- [ ] `model/slotOverlap.ts` — which slots overlap (shared day + overlapping times)
- [ ] `io/validateInput.ts` — plain-language errors with tab + row numbers
- [ ] `io/buildProblem.ts` — validated input → CSP problem
- [ ] All hard constraints in `constraints/hard/` (one file each)
- [ ] `checker/checkSchedule.ts` — independent re-verification of any schedule
- [ ] Checker tests against `samples/tiny` (both valid and deliberately broken schedules)

## M2 — Core solver (hard constraints only)

- [ ] `trace/trace.ts` — structured trace events
- [ ] `solver/prune.ts` — node consistency, unplaceable-section reporting
- [ ] `solver/ordering.ts` — MRV, degree, LCV
- [ ] `solver/backtrack.ts` — backtracking + forward checking under a budget
- [ ] `solver/solve.ts` — single-run orchestrator
- [ ] Solves `samples/tiny`; checker confirms zero hard violations

## M3 — Soft constraints and repair

- [ ] Soft constraints in `constraints/soft/` (prime time, instructor preference, room fit, course spread)
- [ ] `solver/cost.ts` — weighted cost (Off/Low/Medium/High → 0/1/5/20)
- [ ] `solver/minConflicts.ts` — soft-cost improvement and over-constrained fallback
- [ ] `samples/impossible` — returns a best-effort schedule with flagged violations, no crash

## M4 — Multiple results

- [ ] `compare/diffSchedules.ts` — sections that differ between two schedules
- [ ] `solver/diversity.ts` — penalty for repeating earlier options' assignments
- [ ] `solver/solveMany.ts` — N distinct options, deduped, ranked, each checked and traced
- [ ] Deterministic batch: same input + base seed ⇒ same options
- [ ] Tune the minimum-difference threshold on the sample datasets

## M5 — User interface

- [ ] Solver in a Web Worker with progress ("Building option 2 of 3…")
- [ ] Step 1: Load (template download, file drop)
- [ ] Step 2: Review (validation messages, priority toggles, number of options)
- [ ] Step 3: Results (options summary table, timetable views, violations, "why here?", compare two options)

## M6 — Spreadsheet I/O and release

- [ ] Choose `.xlsx` library (SheetJS vs. ExcelJS)
- [ ] `io/readWorkbook.ts`, `io/writeSchedule.ts` (one tab per option + summary tab)
- [ ] Downloadable template workbook with example data
- [ ] `samples/department` (~200 sections)
- [ ] Deploy as a static site (GitHub Pages)

## M7 — Class report

- [ ] Experiments: plain backtracking vs. +forward checking vs. +MRV/LCV vs. +min-conflicts
- [ ] Experiments: option diversity and cost vs. number of options requested
- [ ] Write-up
