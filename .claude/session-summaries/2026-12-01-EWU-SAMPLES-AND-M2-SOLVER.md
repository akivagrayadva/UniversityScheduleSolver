# Session Summary: 2026-12-01, real EWU samples and the M2 solver

Branches: `milestone1` (EWU detour), merged to `main` as PR #3, then
`milestone-2`. Commits made by the programmer during the session, in
order: `ec22481 catalogue, fall schedule`, `2c3d329 winter sample case`,
`222a338 Update validateInput.test.ts`, `7282ec5 docs update`, `d600aad
Merge pull request #3`, `3b01100 m2 docs updates`, `fc1b395 build problem
and docs updates`, `a427adf prune algo`, `1e52cdd trace and prune`,
`96f75fb prune and doc updates`, `9fe235f rng shuffler`, `2b10a2d ordering
and maps`, `7c203fa backtracking algo`, `9c397a6 continue working on
backtracking algo`, `ceb0d91 tweak limits`, `ce5d19b Update
PROJECT-CONTEXT.md`, `63723ed finish HC solve algo`, `34d8327 update docs
and examples`. This file is uncommitted at the time of writing.

## End state

- **Milestone 2 is complete.** Every M2 ROADMAP box is ticked: tiny (5 and
  4 slots) and all three real EWU terms solve with zero hard violations,
  the section order matches `courseOrderWhenTied`, same seed => same result.
- 419 tests pass (30 files). Coverage: statements 99.9%, branches 100%,
  functions 99.6%, lines 99.9%. Lint and build clean; ASCII-only; no real
  instructor name in any committed file.
- The full test run takes about 10 s under coverage (it was about 4 s);
  the ten-seed restart runs over three real terms are most of it.
- Next: plan Milestone 3 (PROJECT-CONTEXT, Current Phase Goals, lists six
  open questions).

## Accomplished

1. **Real department reference case** (a detour before M2 code), from the
   programmer's advisor's EWU planning documents:
   - Source PDFs gitignored in `samples/real_sample-ewu_spring_2026/`,
     with the private `instructor-key.txt`.
   - `samples/ewu-catalog.json` (shared catalog tabs) plus one file per
     term (`ewu-fall-2025`, `ewu-winter-2026`, `ewu-spring-2026`), each with
     the published timetable as `.expected.json`.
   - `ewuInput(term)` / `ewuReference(term)` in `src/testing/problem.ts`.
   - Tests: the catalogue validates; hand-worked depths; the source's own
     mistakes (MATH 114 missing, APE, a too-new course) give one message
     each; the checker finds zero violations in all three published
     timetables (138 sections) and catches a broken copy.
   - `docs/examples/ewu-2025-26.md`: sources, modeling choices, stand-ins,
     problems found, observations, how to add a term.
2. **M2 planned and built, test-first**, in the agreed order:
   - `Problem.depthOf` (buildProblem).
   - `src/trace/trace.ts` (`TraceEvent`; step 2 merged into step 3).
   - `src/solver/prune.ts`: domains, prune events (counts under the first
     rule broken), unplaceable sections with example messages.
   - `shuffle` in `src/util/rng.ts` (with a bias test).
   - `src/solver/ordering.ts`: `sectionKeys` (depth, degree), `nextSection`,
     `orderValues`.
   - `src/solver/backtrack.ts`: backtracking, check budget, best partial,
     trace; `forwardCheck` with its invariant tested on a real timetable.
   - `src/solver/restarts.ts` (added after real data; see Findings).
   - `src/solver/limits.ts`: every tunable number, the budget measured.
   - `src/solver/solve.ts`: prune -> restarts -> checker, tested end to end
     from raw JSON.
3. **Docs** kept in step throughout: PLAN (solver pipeline, trace shape,
   budget, restarts, known simplifications for stacked courses and
   campuses), PROJECT-CONTEXT (M2 decisions moved to Decisions Made; M3
   goals), FILE-ORGANIZATION, ROADMAP, samples/README.

## Findings from real data

- **The model fits a real department.** Stacked 4xx/5xx pairs as one
  section, labs as coreqs plus one conflict pair per lab section, and
  campus as a room feature: three published timetables pass the checker.
- **Labs:** 29 of 51 meet at their lecture's hour on the other days; the
  other 22 are one-day blocks; none is anything else (coreqProximity
  evidence).
- **Single solver attempts get trapped.** An early choice spends an
  instructor's last slot that a later section needs (winter: seven
  sections compete for I02 and I07's seven slots). Plain backtracking only
  revisits the latest choice; forward checking only notices once a domain
  is empty. With forward checking, 11 of 20 winter seeds and 14 of 20
  spring seeds are trapped; restarts finish every seed of every term within
  4 attempts.
- **Which seeds get trapped depends on the data:** adding spring to the
  shared catalogue changed the fall and winter outcomes. Tests promise
  completion only with restarts, over many seeds.
- **Checks alone are an unfair comparison** between plain backtracking and
  forward checking (one forward-checking step costs about a thousand cheap
  checks). M7 must compare time too.
- **Budget:** measured on battery after a warm-up: trapped attempts run
  1.79-1.83 million checks/s; 10 s x 1,785,334 x 0.8 => 14,000,000 checks.
  Typical solves take a small fraction of a second.
- **Campus travel happens:** I01 teaches in Spokane at 08:00 and 10:00 and
  in Cheney at 13:00; the model does not know travel time.

## Decisions (all the programmer's)

- **EWU samples:** PDFs and the instructor key stay off git; committed
  JSON uses codes (numbered by first appearance, never renumbered); shared
  catalogue + one file per term; stacked pair = one 4xx section; labs as
  coreqs plus a conflict pair per lab section (EWU treats labs as their own
  courses); campus as a room feature; level from the course number;
  MATH 114 added, APE dropped (MATH 114 already shows a never-offered
  prerequisite node); neutral stand-ins (capacity 40, enrollment 30, all
  prime time, limits = most taught in any term).
- **All eleven M2 design decisions as recommended**, with two amendments:
  the budget counts **checks** rather than steps, and every tunable number
  lives in `src/solver/limits.ts` ("no magic numbers").
- **Benchmark machine:** the programmer's laptop (i5-1334U, on battery);
  target about 10 s per option.
- **Step 2 merged into step 3** (the trace type is created with its first
  user).
- **Unplaceable reasons use the rules' own messages** (option a); short
  labels wait for M5's "why here?".
- **Option C for trapped attempts:** restarts now; stronger propagation
  (instructor capacity, the "naked pairs" idea from extensions of Norvig's
  sudoku solver) is a stretch item, to be measured against restarts.

## Who wrote what

**Programmer:**
- Obtained the EWU documents (and the spring timetable mid-session).
- Every decision above, including the APE reasoning, the lab-pairing
  rationale, counting checks, tunable constants, the laptop benchmark,
  and recognizing restarts as the classic remedy.
- Proposed the naked-pairs idea as a future exploration.
- Ran the battery measurement (unplugged on request). All commits.

**Agent:**
- All code and tests written this session: `prune.ts`, `trace.ts`,
  `ordering.ts`, `backtrack.ts`, `restarts.ts`, `limits.ts`, `solve.ts`,
  `shuffle`, `Problem.depthOf`, the EWU helpers, and every test file change.
- The EWU sample JSON (via throwaway extraction scripts, not committed),
  the worked doc, and all doc edits, from the programmer's decisions.
- The diagnostics behind the findings (throwaway scratch tests, deleted).
- One small change outside the solver: `mustGet` now accepts a
  `ReadonlyMap`.

**Agent slips, caught and fixed in session:**
- Miscounted rows twice (fall/winter "45/43" were 46/44; spring "52" was
  48); corrected after recounting by hand.
- The first catalogue parse split titles ending in a number ("1 Lab"); its
  own check caught it.
- Predicted plain backtracking would finish both EWU terms (winter
  thrashed), and later that forward checking fixes the winter trap (one
  lucky seed). Both corrected from measurements; tests that pinned
  single-seed EWU outcomes were replaced with data-independent claims.
- A restart-budget test ignored that one forward-checking pass costs about
  1,000 checks; a solve test removed a slot that an instructor's
  preferences still named (validation caught it).
- `limits.ts` comments quoted old-catalogue numbers after spring changed
  the data; updated.
- Two ten-seed tests exceeded Vitest's 5 s limit under coverage; given a
  30 s per-test limit (not a coverage change).

## Worth walking through again

Ranked by how likely they are to trip up future maintenance:

1. **`forwardCheck`'s invariant** (why pair rules can be asked against the
   new section alone, and why the instructor limit is only re-asked for
   the same instructor; a new global rule must revisit this).
2. **`searchWithRestarts`' result and trace assembly** (do-while, the
   exhausted stop, `reduce` for the best attempt, step offsets).
3. **`backtrack`'s `place` recursion** (returning the dead-end section, the
   out-of-budget unwind without events, the best-partial copy).
4. **Prune's accounting** (first rule broken, `firstRemoved`, why
   `HARD_CONSTRAINTS` order now affects counts).
5. **`nextSection`'s `||` chain** and plain character order (not
   `localeCompare`).
6. **The EWU extraction recipe** for adding a term (worked doc, "How spring
   was added").

## Next session

Start Milestone 3 with the "Milestone Start" prompt (PROMPT-QUICK-REF).
PROJECT-CONTEXT's Current Phase Goals lists what is already in place (the
soft-cost hook in `orderValues` and `solve.ts`) and six questions to
settle first; the first is whether to remove `problem.qualified` and
`problem.blockedBy`, which nothing used by the end of M2.
