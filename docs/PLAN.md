# Course Correction — Project Plan

A browser-based tool that builds weekly university course schedules using
constraint satisfaction (CSP). The admin loads a spreadsheet, chooses a few
priorities, clicks **Solve**, and gets several alternative schedules to
compare, each with a report that explains every decision.

Progress is tracked in [ROADMAP.md](../ROADMAP.md).

## Guiding principles

1. **KISS.** No bells and whistles until the core works.
2. **Modularity.** One file = one task or algorithm.
3. **Transparency.** Every pruning, assignment, backtrack and repair is
   traced. An independent checker re-verifies the output from scratch.
4. **Good beats perfect.** The goal is *minimum* constraint violations.
   An unsolvable input yields the best schedule found plus a list of issues
   for admin review — never a crash or a blank screen.
5. **Non-expert users.** No console, no install, no tutorial. Open a link,
   load a file, click Solve.

## Non-goals

- No machine learning / training on past schedules. Pure CSP.
- Nothing specific to one university or one term system. The solver only
  knows "a weekly pattern of named time slots"; quarters vs. semesters never
  enter the model.
- No storage. No server, no database, no `localStorage`, no cookies. Input
  file in, output file out; the data never leaves the admin's machine.
- Cross-listed courses and lecture/lab linking get no special handling
  (see "Known simplifications").

## Platform

| Concern       | Choice                                             |
|---------------|----------------------------------------------------|
| Language      | TypeScript                                         |
| UI            | React (via Vite)                                   |
| Tests         | Vitest                                             |
| Hosting       | Static site (e.g. GitHub Pages) — no backend       |
| Heavy compute | Solver runs in a Web Worker so the page stays live |

The solver core (`src/model`, `src/constraints`, `src/solver`,
`src/checker`, `src/trace`) is plain TypeScript with **no React or DOM
imports**, so it can be tested in Node and reused in other front ends.

## Input: one spreadsheet, one tab per concept

The key distinction is between **what is possible** (Adam *can* teach
ENG 456) and **what is needed this term** (Winter *needs* two sections of
ENG 456).

| Tab                | One row per…            | Columns                                                                 |
|--------------------|-------------------------|-------------------------------------------------------------------------|
| **TimeSlots**      | meeting block           | `id`, `group` (e.g. `MWF50`, `TR75`, `LAB3H`), `days` (`MWF`), `start`, `end`, `primeTime` (Y/N) |
| **Rooms**          | room                    | `id`, `capacity`, `features` (comma list, e.g. `lab, projector`)        |
| **Instructors**    | instructor              | `id`, `name`, `maxSections`, `unavailableSlots`, `preferredSlots`       |
| **Qualifications** | (instructor, course)    | `instructor`, `course` — *who can teach what* (persistent)              |
| **Sections**       | section needed this term| `id`, `course`, `enrollment`, `slotGroup`, `requiredFeatures`, `instructor` (optional pin) |
| **ConflictGroups** | (group, section)        | `group`, `section` — sections that must not overlap (e.g. a lecture and its lab, or a cohort's required courses) |
| **Settings**       | soft constraint         | `constraint`, `priority` (`Off` / `Low` / `Medium` / `High`)            |

Notes:
- `slotGroup` ↔ `TimeSlots.group` is a plain string match. Each university
  defines whatever groups match its calendar.
- A template workbook (with a filled-in example) is downloadable from the
  app. Input validation reports problems in plain language with tab + row
  numbers, e.g. *"Sections row 14: instructor 'Dr. Smth' is not on the
  Instructors tab."*

## CSP formulation

- **Variables:** sections.
- **Values:** triples `(timeSlot, room, instructor)`.
- **Domains:** built by pruning against single-section (unary) constraints.
  The instructor dimension is small in practice because qualification lists
  have little overlap outside intro courses.

### Hard constraints (must hold; very large penalty if violated)

| File                    | Kind   | Rule                                                     |
|-------------------------|--------|----------------------------------------------------------|
| `slotGroup.ts`          | unary  | Slot's group matches the section's `slotGroup`           |
| `roomCapacity.ts`       | unary  | Room capacity ≥ section enrollment                       |
| `roomFeatures.ts`       | unary  | Room has every feature the section requires              |
| `instructorQualified.ts`| unary  | Instructor is qualified for the course (or is the pin)   |
| `instructorAvailable.ts`| unary  | Instructor is not unavailable in that slot               |
| `roomClash.ts`          | binary | No two sections in the same room in overlapping slots    |
| `instructorClash.ts`    | binary | No instructor in two overlapping slots                   |
| `conflictGroup.ts`      | binary | Sections in the same group don't overlap                 |
| `instructorMaxLoad.ts`  | global | Instructor teaches ≤ `maxSections`                       |

### Soft constraints (weighted penalties; weights from Settings)

| File                      | Penalizes                                                |
|---------------------------|----------------------------------------------------------|
| `primeTime.ts`            | Section placed in a non-prime-time slot                  |
| `instructorPreference.ts` | Instructor teaching outside their preferred slots        |
| `roomFit.ts`              | Wasted seats (small class in a big hall)                 |
| `courseSpread.ts`         | Multiple sections of one course at the same time         |

Priority → weight: `Off = 0`, `Low = 1`, `Medium = 5`, `High = 20`.
Hard-constraint violations are weighted far above any possible soft total,
so one weighted cost function ranks every schedule.

All constraints share one interface (roughly):

```ts
interface Constraint {
  id: string;
  kind: "hard" | "soft";
  scope: "unary" | "binary" | "global";
  /** Returns each violation with a human-readable reason. */
  check(schedule: Schedule, problem: Problem): Violation[];
}
```

## Solver pipeline

Each step is its own file in `src/solver/`; `solve.ts` only orchestrates.

1. **`prune.ts` — node consistency.** Remove every domain value that breaks a
   unary constraint, logging the reason counts per section. A section left
   with an empty domain is reported immediately as **unplaceable** with the
   reason (e.g. *"CS-101-01: no room seats 250"*) and is left unscheduled.
2. **`backtrack.ts` — backtracking + forward checking**, with ordering
   from `ordering.ts`:
   - **MRV:** pick the section with the fewest remaining values.
   - **Degree:** break ties by how many other sections it constrains.
   - **LCV + soft cost:** try values that remove the fewest options from
     neighbours first, then lowest soft cost. Good schedules appear early.
   - Runs under a step/time budget.
3. **`minConflicts.ts` — local search.**
   - If backtracking found a full schedule: improve the soft cost while
     keeping all hard constraints satisfied.
   - If backtracking ran out of budget: start from its best partial
     schedule and minimize the total weighted cost (hard + soft).
4. **Result:** best schedule found + all remaining violations, each marked
   *needs admin review*. Zero violations is the happy path, not the only
   acceptable one.

**Determinism:** all randomness goes through a seeded RNG (`util/rng.ts`).
Same input + same seed ⇒ same output, so any run can be reproduced and
hand-checked.

## Multiple results

The solver's output is never final: an expert reviews it and a department
meeting decides. So instead of one answer, the solver returns **several
distinct options** (default 3, admin-adjustable) for the meeting to work from.
Even when many conflict-free schedules exist, a choice between real
alternatives is more useful than a single take-it-or-leave-it answer. This is
where extra compute time pays off for the user.

How (`solver/solveMany.ts`, orchestrating the single-run `solve.ts`):

1. **Option 1** is a normal run with seed `s`.
2. **Option k** runs with seed `s + k` *plus* a diversity penalty
   (`solver/diversity.ts`): a small soft cost for every section given the
   same (slot, room, instructor) it had in an earlier option. That pushes the
   search toward genuinely different schedules instead of reshuffles.
   - The diversity penalty is always lower than any Medium/High soft
     constraint, so it never trades real quality for novelty.
3. **Dedupe:** `compare/diffSchedules.ts` counts how many sections differ
   between two schedules. A new result that differs from an earlier option in
   fewer than a minimum number of sections is discarded and retried with the
   next seed (bounded attempts). If the problem has fewer distinct good
   schedules than requested, it returns fewer options and says so.
4. **Rank** options by (hard violations, then total soft cost).
5. **Check each option independently** with the checker, and keep a
   separate trace for each.

Options run one after another in the Web Worker, with progress shown
("Building option 2 of 3…") and a time budget per option. The whole batch is
deterministic: same input + same base seed ⇒ same set of options.

What the admin sees (Results step):

| Option | Hard violations | Prime-time | Instructor pref. | Room fit | Spread | Differs from #1 |
|--------|-----------------|------------|------------------|----------|--------|-----------------|
| 1      | 0               | 3          | 1                | 12       | 0      | —               |
| 2      | 0               | 5          | 0                | 9        | 1      | 41 sections     |
| 3      | 1 ⚠             | 1          | 0                | 8        | 0      | 57 sections     |

Clicking an option opens its timetable, violations and "why here?". A
**compare** view highlights the sections that differ between any two options.
"Download all" produces one workbook with a tab per option plus a summary tab.

## Transparency

- **Trace (`trace/trace.ts`).** Structured events:
  `{ step, phase, event: "prune" | "assign" | "backtrack" | "repair", section, value, reason }`.
  The UI shows a summary; the full trace downloads as CSV.
- **"Why here?" per section.** E.g. *"360 options → 24 after pruning
  (300 room too small, 36 instructor unavailable). Chosen: TR 10:30, Room
  B12, Dr. Lee. Soft cost 0."*
- **Independent checker (`checker/checkSchedule.ts`).** Takes the input and
  the output schedule and recomputes every violation from scratch, without
  using solver code. It is both the user-facing proof and the main testing
  tool. **Built before the solver.**

## User interface (3-step wizard)

1. **Load** — download the template, or drop in a filled workbook.
2. **Review** — validation results in plain language; set soft-constraint
   priorities with Off/Low/Medium/High toggles.
3. **Results** — options summary table (see "Multiple results"); for each
   option a timetable grid (view by room / instructor / course), violations
   list, "why here?" on click; compare two options; download one option or
   all of them (spreadsheet) and the traces (CSV).

## Project layout

```
src/
  model/        types.ts, slotOverlap.ts
  io/           readWorkbook.ts, validateInput.ts, buildProblem.ts, writeSchedule.ts
  constraints/
    hard/       slotGroup.ts, roomCapacity.ts, roomFeatures.ts, instructorQualified.ts,
                instructorAvailable.ts, roomClash.ts, instructorClash.ts,
                conflictGroup.ts, instructorMaxLoad.ts
    soft/       primeTime.ts, instructorPreference.ts, roomFit.ts, courseSpread.ts
  solver/       prune.ts, ordering.ts, backtrack.ts, minConflicts.ts, cost.ts, solve.ts,
                diversity.ts, solveMany.ts
  compare/      diffSchedules.ts
  checker/      checkSchedule.ts
  trace/        trace.ts
  util/         rng.ts
  ui/           React components for the wizard
  worker/       solver.worker.ts
samples/        tiny (hand-solvable), impossible (over-constrained), department (~200 sections)
docs/           PLAN.md
```

## Milestones

Milestones and their progress live in [ROADMAP.md](../ROADMAP.md).

Target scale: department level (50–300 sections), producing 3 options in
reasonable time. Whole-university runs are a stretch goal.

## Known simplifications

- **Cross-listed courses** are entered as separate sections. At worst this
  produces an obvious, easily-reviewed room/instructor clash.
- **Labs** are entered as their own sections (same course properties,
  their own `slotGroup`). To keep a lab off its lecture's time, put both in a
  ConflictGroup — no special code needed.
- **Unplaceable sections** (empty domain after pruning) are reported, not
  forced. The fix is a data change the admin makes.

## Open decisions (for later milestones)

- Spreadsheet library for `.xlsx` I/O (SheetJS vs. ExcelJS) — decide in M6;
  CSV is the fallback.
- Minimum-difference threshold for "distinct" options: a fixed count, or a
  percentage of sections? Tune in M4 against the sample datasets.
