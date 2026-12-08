# Session Summary: 2026-12-08, M4 multiple results

Branches: `milestone-3`, merged to `main` as PR #5, then `milestone-4`.
Commits made by the programmer during the session, in order: `27684aa
Merge pull request #5`, `048de53 diffSchedules`, `5d3a086 Update
FILE-ORGANIZATION.md`, `16eb7f5 docs updates with battery-power test`,
`e7b24fa diversity`, `b30e6dd minConflicts`, `b679ccd penalties for the
solver`, `f5fe895 solve many`, `80fce92 Update solveMany.test.ts`,
`48c6581 docs updates`, `f97cfd8 docs updates`. This file is uncommitted
at the time of writing.

## End state

- **Milestone 4 is complete.** Every M4 ROADMAP box is ticked:
  `diffSchedules`, the diversity penalty, `solveMany`, and the
  deterministic batch.
- 579 tests pass (43 files). Coverage: statements 99.9%, branches 100%,
  functions 99.6%, lines 99.9%. Lint and build clean; ASCII-only.
- Next: plan Milestone 5, the user interface (PROJECT-CONTEXT, Current
  Phase Goals, lists what is in place and five questions).

## Accomplished

Planned in 7 steps (4 split into 4a and 4b):

1. **`compare/diffSchedules.ts`:** `differs` (the one definition of a
   different section: new slot or instructor, or placed in only one) and
   `diffSchedules` (every change listed, rooms included; `different`
   counts only what `differs` counts). Hand-worked oracle: tiny's two
   reference schedules are 3 apart.
2. **Measurement** (scratchpad script, nothing committed): how far apart
   plain `solve` results are across seeds, on tiny and the three EWU
   terms. Numbers recorded in PLAN and PROJECT-CONTEXT.
3. **`solver/diversity.ts`:** `DiversityPenalty`, `diversityPenalty`
   (weight per section repeating any earlier option, charged once), and
   `DIVERSITY_WEIGHT` (1) in `limits.ts`. Agrees with `diffSchedules` on
   random schedule pairs.
4. **(a) `minConflicts` takes an optional penalty** in three places: the
   starting total, each move's change, and which sections count as
   conflicted. **(b) `solve` takes it too:** added to the value score,
   passed to repair, runs compared by real + penalty, and the reported
   `cost` is now `scheduleCost` (never the penalty). `NO_PENALTY` moved to
   `diversity.ts`. Without a penalty both are byte-for-byte unchanged
   (baselines of 24 repairs and 15 solves recorded before each change).
5. **`solver/solveMany.ts`:** `minimumDifferent` (10%, rounded up, at
   least 1, integer arithmetic), and `solveMany`: running seed counter,
   penalty against kept options, discard if too close to any, at most 2N
   solves, stable ranking by real cost, `differsFromFirst`, and a
   plain-language `shortfall`. `OPTION_MIN_DIFFERENCE_PERCENT` and
   `OPTION_SOLVES_PER_OPTION` in `limits.ts`.
6. **Deterministic batch:** identical batches from the same input and
   base seed (tiny, `impossible.json` with 2 discards, EWU fall), and a
   different batch from a different base seed.
7. **Docs:** PLAN ("Multiple results" rewritten with the decisions and
   measurements; Open decisions; the solve result), ROADMAP, PROJECT-CONTEXT
   (What Works, "Solver decisions (M4)", Known Issues, Open Decisions, M5
   goals), FILE-ORGANIZATION. Then the programmer's check-in prompt design
   and two stretch ideas (below) were folded in.

Also: `vite.config.ts` got `testTimeout: 30_000`, replacing five per-test
timeouts.

## Findings and measurements

All on battery, on the benchmark laptop.

- **Plain reseeds are already far apart on real data:** EWU results 17-67%
  apart (median 41-52%), tiny 56-100%; none of 135 seed pairs fell under
  10%. So the 10% rule guards small or tight problems.
- **Counting rooms would make nearly every section "differ"** (EWU's
  rooms are interchangeable stand-ins of capacity 40): 38-48 of 44-48
  sections per pair, against 8-31 by slot or instructor. This confirmed
  decision 1.
- **9-11 sections per EWU term can never differ** (one possible slot and
  instructor after pruning), capping a difference at 76-81%.
- **A real-term solve takes 3-8 s**, not "about 3 s" as recorded before
  (spring up to 7.9 s); `limits.ts` still said "well under a second".
  Both corrected.
- **The penalty at weight 1** brings option 2 near the most it can differ
  (median sections different from option 1: fall 24 -> 31 of at most 35,
  winter 19 -> 25 of 33, spring 24 -> 35 of 39; tiny all 9), with real soft
  cost moving only within seed noise and no change in run time. Weight 5
  added about one more section.
- **Search alone on EWU:** with the penalty, option 2 never differed less
  than a plain reseed (18 of 18 seeds), but its soft cost sometimes jumped
  until repair fixed it. EWU is measured, not tested, for that reason.
- **Repair alone, from tiny's zero-cost reference with the walk off,**
  moves 7 of 9 sections away under the penalty, keeping real cost 0;
  without the penalty it makes no move at all.
- **`impossible.json` is where the batch logic really works:** different
  seeds can give the identical schedule, so results are discarded and
  retried; a later seed's option is sometimes ranked first; options cost
  90 / 120 / 140 soft, because the cheapest schedules are near-copies.
- **0.1 x 30 is 3.0000000000000004 in floating point,** which would round
  up to 4 sections; hence a whole-number percent.

## Decisions (all the programmer's)

- All nine M4 planning decisions as recommended (PROJECT-CONTEXT, "Solver
  decisions (M4)"): slot-or-instructor difference; penalty 1 per repeated
  section, steering only; running seed counter; 10% against every kept
  option; per-solve budgets with at most 2N solves; ranking by real cost;
  unscheduled vs. clash left open; progress deferred to M5.
- Keep `DIVERSITY_WEIGHT` at 1 after the measurement.
- `testTimeout: 30_000` project-wide.
- **The check-in prompt (the programmer's own design):** no hard time
  limit; after a threshold, a banner offers "see the results so far",
  "keep improving for up to another 60 seconds" or "keep going until it
  finishes", while the solver keeps running, so deciding time is free
  solve time; it re-prompts and says when. Agreed as M5 core, refined
  with the agent: a banner rather than a pop-up, an always-visible Stop
  button, honest wording, results streamed from the worker so stopping is
  instant, and stopping points recorded for reproducibility. The
  keep-improving mode (extra time buying runs beyond the budgets) went to
  stretch.
- **Two stretch ideas (the programmer's):** a hand-made working/thinking
  animation while the solver runs, and a visual schedule generator script
  (probably Python, run locally) for presenting options in meetings.

## Who wrote what

**Programmer:**
- Every decision above.
- The check-in prompt idea and its core design, including the "you'll see
  this again" fairness line; the animation and visual-schedule ideas.
- Unplugged the laptop for both measurement runs.
- All commits; merged PR #5.

**Agent:**
- All code and tests this session: `diffSchedules`, `diversity`, the
  penalty in `minConflicts` and `solve`, `solveMany`, the determinism
  tests, the new limits, and the `testTimeout` setting.
- All doc edits, from the programmer's decisions and ideas.
- Throwaway measurement and baseline scripts in the scratchpad (none in
  the repository).

**Agent slips, caught and fixed in session:**
- **Step 4b's code was written before its tests,** against the test-first
  rule. Made up for by planting three bugs afterwards: two were caught at
  once; the third (reporting the penalized cost instead of the real one)
  was not, because tiny's option 2 ends with no penalty at all. A test
  with a penalty on every value was added, and catches it.
- **Timeouts patched test by test first.** In 4a the first coverage run
  failed on the 5 s default and the agent added per-test timeouts; in 4b
  the suite failed a different real-term test each run. The fix was the
  project-wide setting (programmer approved), with the per-test ones
  removed.
- A test used a non-null assertion (`!`), which nothing else in the
  codebase does; replaced before the first run.
- A test-table name printed a whole value object (`%s` twice); fixed.
- `limits.ts` was read through the shell, not the Read tool, so an edit
  warned that the file had changed since read; checked with `git diff`
  that only the intended lines changed.
- A wrapped PROJECT-CONTEXT line began with "- 1", which Markdown would
  render as a list item; reworded.

## Worth walking through again

Ranked by how likely they are to trip up future maintenance:

1. **The penalty inside `minConflicts`:** the three places it joins the
   cost, and why the "conflicted sections" one matters most (without it, a
   zero-cost option 1 gives repair nothing to move).
2. **`solve`'s two costs:** the runs are compared by real + penalty, but
   the result reports `scheduleCost`; why `repair.cost` is no longer what
   the admin sees.
3. **`solveMany`'s loop:** the running seed counter, discards not joining
   the penalty, the 2N cap, the stable sort, and `differsFromFirst`
   measured after ranking.
4. **`differs` vs. `identical`** in `diffSchedules`: one decides what is
   listed, the other what is counted.
5. **Why the tests trust "unchanged"**: baselines recorded outside the
   repository before each change, compared byte for byte, alongside the
   zero-penalty equality tests.
6. **The check-in prompt's worker design** (for M5): the worker can send
   but not read messages mid-solve, so stopping means keeping the last
   posted results and ending the worker.

## Next session

Start Milestone 5 with the "Milestone Start" prompt (PROMPT-QUICK-REF).
PROJECT-CONTEXT's Current Phase Goals lists what is in place
(`validateInput` messages, `takeTogetherPairs`, `solveMany`) and five
questions to settle first: what Load accepts before `.xlsx` reading (M6),
progress from the worker, the check-in prompt, component testing (jsdom,
React Testing Library), and showing the penalty in traces. PLAN rates the
UI the riskiest area, so small pieces and walkthroughs matter most.
