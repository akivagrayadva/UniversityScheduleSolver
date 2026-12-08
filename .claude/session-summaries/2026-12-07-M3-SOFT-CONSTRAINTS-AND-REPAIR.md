# Session Summary: 2026-12-07, M3 soft constraints and repair

Branches: `milestone-2` (planning and cleanup), merged to `main` as PR #4,
then `milestone-3`. Commits made by the programmer during the session, in
order: `51589f0 cleanup`, `676f0e8 Merge pull request #4`, `ca9a6ee types
and buildProblem`, `f7c2ac6 constraints updates`, `1f6aa8b unary soft
constraints`, `b135b4c section spread soft constraint`, `b631815 take
together overlap soft constraint`, `d2ce41c constraint tests update`,
`7c4b2bd check schedule constraints`, `1b2cdd0 costs, limits, and problem
testing`, `2c49731 docs updates`, `9631944 backtracking updates`, `cc24c54
minimum conflicts evaluation`, `f257169 core soft constraint and repair
algos done`, `e2dec79 impossible sample case`. This file is uncommitted at
the time of writing.

## End state

- **Milestone 3 is complete.** Every M3 ROADMAP box is ticked: six soft
  rules, the agreement rule for all 17 constraints, `cost.ts`,
  `minConflicts.ts`, tiny at eng-pathway's optimum, and
  `samples/impossible.json`.
- 533 tests pass (40 files). Coverage: statements 99.9%, branches 100%,
  functions 99.6%, lines 99.9%. Lint and build clean; ASCII-only. The
  coverage run takes about 14 s.
- Next: plan Milestone 4 (PROJECT-CONTEXT, Current Phase Goals, lists what
  is in place and four questions).

## Accomplished

Planned in 12 steps, built test-first:

0. **Cleanup:** removed the unused `problem.qualified` and
   `problem.blockedBy`; fixed a stale ROADMAP note.
1. **`Problem` gains `pairWeight` and `sectionCount`** (prerequisite graph
   built once in `buildProblem`). Matches `tiny.expected.json`'s 14 pairs,
   total weight 29.5.
2. **Factories generalized** (`constraint.ts`): private `unaryConstraint`
   and `pairConstraint` with kind and a `Finding` (message, or message and
   cost); hard wrappers unchanged; soft wrappers typed to soft ids; a
   `SoftConstraint` type so Settings lookups need no cast.
3. **Six soft rules** in `constraints/soft/` and `SOFT_CONSTRAINTS`:
   `primeTime`, `blackoutAvoid`, `instructorPreference` (exact slot),
   `roomFit` (empty-seat fraction), `sectionSpread`, and
   `takeTogetherOverlap` (written out in full so check() works from the
   input and localCost() from the tables). eng-pathway's layouts score
   exactly 0 / 1 / 3.5.
4. **The agreement rule for all 17 constraints** (`constraint.test.ts`):
   40 random schedules over a richer tiny plus the real EWU timetables,
   with every rule required to fire somewhere. A planted bug fails it on
   the first schedule. Shared helpers moved to `src/testing/problem.ts`
   (`richTinyProblem`, `randomSchedule`, `shaken`).
5. **The checker reports soft violations** (unweighted, Off skipped);
   `hardOnly` test helper; solver tests that meant "valid" now say "no
   hard violations".
6. **`solver/cost.ts`:** `scheduleCost` (from the checker), `compareCost`
   (hard first; soft within `SOFT_COST_EPSILON` ties), `valueScore`,
   `moveDelta` (exact; tested on random and real moves), `isZeroCost`.
7. **Value ordering by soft cost:** `score` optional in `backtrack`;
   `scoreFor` gives it to a restart run's first attempt only; `solve`
   passes `valueScore`.
8. **`solver/minConflicts.ts`** (repair) with the walk, and (step 9)
   **`solve.ts`** rewritten: up to `REPAIR_RUNS` search-then-repair runs keeping the
   best; separate search and repair budgets.
9. **`samples/impossible.json`** (step 10) and its expected file (tiny with 2 usable
   slots and ENG 101 at 100 students; minimum hard cost 3).
10. **Docs** (step 11) kept in step: PLAN (soft rule table, compare-in-order, cost
   units, factories, value order, repair design, budgets, result), the
   samples README, ROADMAP, PROJECT-CONTEXT (M3 decisions, Open Decision,
   What Works, M4 goals), FILE-ORGANIZATION.

## Findings and measurements

- **The department's own timetables** cost 164.3 / 132.4 / 169.1
  take-together (fall, winter, spring), and 3,343 / 2,704 / 3,441
  weighted soft overall under PLAN's default Settings. The solver's median
  search result already scores 2,114 / 2,360 / 2,934, by a cost model that
  cannot see real preferences, enrollments or campus travel.
- **Soft-cost value ordering** (EWU, 20 seeds): no more trapped attempts
  (slightly fewer), about 3% more checks, median soft cost 26-41% lower.
- **localCost differences are not move costs for instructorMaxLoad** (one
  violation names all of an instructor's sections): moveDelta works out
  whole-schedule rules with check() before and after.
- **Repair got stuck in local minima on tiny** (7/50 seeds with 5 slots,
  18/50 with 4): with 5 slots the unblocking move belonged to a section
  with no cost (never "conflicted"); with 4 slots several sections had to
  change together. Walk 0.3 plus 4 runs: 0 of 100 stuck.
- **A repair check costs about 27 times a search check** (66,000-71,000
  vs 1.79 million per second, both on battery), so one budget could not
  keep the time target.
- **PLAN's fraction example used a sequential pair** (ENG 201 with 350);
  corrected to ENG 202.

## Decisions (all the programmer's)

- All twelve M3 planning decisions as recommended (PROJECT-CONTEXT,
  "Solver decisions (M3)"), with **decision 3 (unscheduled vs. a clash,
  both cost 1) recorded as an Open Decision to revisit**: unscheduled may
  be better once the solver's behavior is known.
- `takeTogetherOverlap` written without the factory, so check() and
  localCost() take separate paths.
- `SOFT_COST_EPSILON` = 1e-9.
- Stall limit per section (`REPAIR_STALL_MOVES_PER_SECTION` = 10).
- Local minima: the walk and repair runs together (A and C).
- Budgets: option (a), 10 s per option = 5 s search + 5 s repair, each
  with its own measured check budget (search 7,000,000; repair 260,000).

## Who wrote what

**Programmer:**
- Every decision above, including keeping decision 3 open, A and C, and
  the 5 + 5 split.
- Ran the repair-rate measurement on battery.
- All commits; merged PR #4.

**Agent:**
- All code and tests this session: the `Problem` tables, the factory
  refactor and `SoftConstraint`, the six soft rules and their list, the
  agreement test, the soft-aware checker, `cost.ts`, value ordering,
  `minConflicts.ts`, `solve.ts`, the new limits, the impossible sample,
  and the test-helper moves.
- All doc edits, from the programmer's decisions.
- Throwaway diagnostics and measurements (scratch tests and variant
  copies, all deleted).

**Agent slips, caught and fixed in session:**
- **Renamed `DEFAULT_CHECK_BUDGET` without first finding every user.**
  `solve.ts` kept importing the old name, got `undefined` as its budget,
  and trapped searches never stopped: the test run hung twice (once
  backgrounded by the programmer and stopped, once cut off by a 5-minute
  limit). Leftover test processes were found, confirmed as the agent's,
  and ended. A file write in between was refused because the file had not
  been read in full first, which is why the second run still used the old
  file. Lesson: search for the old name before running anything.
- A first `cost` version needed a type cast (`as SoftConstraintId`);
  replaced by the `SoftConstraint` type.
- An edit script stopped partway on a pattern mismatch; the remaining
  edits were finished by hand and checked by the full suite.
- A test name printed "NaN" (wrong `%i` argument order); fixed.
- Two test layers asked for too much: "repair alone reaches the 4-slot
  optimum" (it needs several runs), and "plain search: checks = steps"
  once solve began scoring values. Both were moved or rewritten to what
  each layer actually promises.
- Real-term solve tests took 3-6 s each after the repair budget, timing
  out under coverage; they now use a short repair budget (they are not
  about a full repair).
- `impossible.json` was first written in a different layout from
  `tiny.json`, which hid the three real edits in a 300-line diff;
  rewritten one row per line.

## Worth walking through again

Ranked by how likely they are to trip up future maintenance:

1. **`moveDelta`** (cost.ts): why unary and pair rules use the localCost
   difference while instructorMaxLoad uses check() before and after; the
   -1 for placing an unscheduled section; the lazy "after" copy.
2. **`minConflicts`' loop**: staying put as the baseline choice (why the
   cost can never rise), the sideways rule (first tie in the shuffle), the
   walk, the stall counter, the running total.
3. **`solve`'s runs**: two budgets, early stop, keeping the best by
   compareCost, and how the trace stitches the winning run's steps.
4. **`takeTogetherOverlap`'s two paths** (check from the input with a
   two-way pair key; localCost from the tables).
5. **The agreement test's design**: the richer tiny, random and shaken
   schedules, and the "every rule fires" guard.
6. **Test helpers that changed meaning**: `hardOnly`, `QUICK_REPAIR`, and
   why the over-full case asserts a total of 3 rather than three
   unscheduled sections.

## Next session

Start Milestone 4 with the "Milestone Start" prompt (PROMPT-QUICK-REF).
PROJECT-CONTEXT's Current Phase Goals lists what is in place (one
deterministic option per seed, `compareCost` for ranking, the cost hooks a
diversity penalty would join) and four questions to settle first.
