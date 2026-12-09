# Course Correction: Project Plan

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
   for admin review -- never a crash or a blank screen.
5. **Non-expert users.** No console, no install, no tutorial. Open a link,
   load a file, click Solve.

## Non-goals

- No machine learning / training on past schedules. Pure CSP.
- Nothing specific to one university or one term system. The solver only
  knows "a weekly pattern of time slots"; quarters vs. semesters never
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
| Hosting       | Static site (e.g. GitHub Pages) -- no backend      |
| Heavy compute | Solver runs in a Web Worker so the page stays live |

The solver core (`src/model`, `src/constraints`, `src/solver`,
`src/checker`, `src/trace`) is plain TypeScript with **no React or DOM
imports**, so it can be tested in Node and reused in other front ends.

## Input: one spreadsheet, one tab per concept

The key distinction is between **what is possible** (Adam *can* teach
ENG 456) and **what is needed this term** (Winter *needs* two sections of
ENG 456). The first kind of tab is a reusable catalog; the second changes
every term.

| Tab                | One row per...          | Columns                                                                 |
|--------------------|-------------------------|-------------------------------------------------------------------------|
| *Catalog (reusable)* | | |
| **Courses**        | course                  | `id`, `title` (optional), `level` (optional: `Freshman` / `Sophomore` / `Junior` / `Senior` / `Graduate`, or `1`-`5`; blank or `0` = not given) |
| **Prerequisites** *(optional)* | (course, requirement) | `course`, `requires`, `type` (`prereq` / `coreq`) -- drives take-together spread; coreqs share one node in the graph (see "Student pathways") |
| **TakeTogether** *(optional)*  | (group, course)       | `group`, `course` -- courses students commonly take in the same term with no prerequisite link (e.g. a first-year package) |
| **Qualifications** | (instructor, course)    | `instructor`, `course` -- *who can teach what*                          |
| **Instructors**    | instructor              | `id`, `name`, `maxSections`, `unavailableSlots`, `preferredSlots` (comma lists of slot times, e.g. `MWF 09:00, TR 13:30`) |
| **Rooms**          | room                    | `id`, `capacity`, `features` (comma list, e.g. `lab, projector`), `restrictedTo` (optional comma list of courses; blank = open to any course) |
| **TimeSlots**      | meeting block           | `group` (e.g. `MWF50`, `TR75`, `LAB3H`), `days` (`MWF`), `start`, `end`, `primeTime` (Y/N) -- no `id` column: a slot is identified by its time |
| **Blackouts** *(optional)* | time window     | `name`, `days`, `start`, `end`, `rule` (`Never` / `Avoid`) -- e.g. *Common Hour, W, 12:00, 13:30, Never* |
| *This term*        | | |
| **Sections**       | section needed this term| `id`, `course`, `enrollment`, `slotGroup`, `requiredFeatures`, `instructor` (optional pin) |
| **ConflictGroups** | (group, section)        | `group`, `section` -- sections that must not overlap (e.g. a lecture and its lab, or a cohort's required courses) |
| **Settings**       | soft constraint         | `constraint`, `priority` (`Off` / `Low` / `Medium` / `High`)            |

Notes:
- **A time slot is identified by its time**, written as days, start and
  end: `MWF 09:00-09:50`. Days use `M T W R F S U` (R = Thursday,
  S = Saturday, U = Sunday), always in that order; times are 24-hour. The
  end is exclusive, so `09:00-09:50` and `09:50-10:40` do not overlap. Two
  TimeSlots rows with the same days, start and end are an error. Elsewhere
  (the Instructors tab, messages) a slot may be written without its end,
  `MWF 09:00`, when only one slot has those days and start; otherwise
  validation asks for the full form.
- `slotGroup` <-> `TimeSlots.group` is a plain string match. Each university
  defines whatever groups match its calendar.
- **Room features** are compared trimmed and lowercased, so `Projector`
  matches `projector`. A room's type is a feature too (`lecture hall`,
  `seminar`, `chem lab`): a section that needs a chem lab requires that
  feature, so no other kind of room can stand in for it.
- **Restricted rooms.** A room with `restrictedTo` filled in may only hold
  sections of the listed courses (e.g. a biochem lab listing the BCHM
  courses keeps out both ENG 101 and BIO 101). Most rooms leave it blank.
- **Blackouts** are windows, not slots: any slot that shares a day with the
  window and overlaps its times is affected (same overlap test as
  slot-vs-slot). `Never` removes those slots outright; `Avoid` makes them a
  soft penalty. Messages name the window: *"MWF 12:00 is blocked: it meets
  during Common Hour (W 12:00-13:30)."*
- A template workbook (with a filled-in example) is downloadable from the
  app. Input validation reports problems in plain language with tab + row
  numbers, e.g. *"Sections row 14: instructor 'Dr. Smth' is not on the
  Instructors tab."*

### Courses vs. sections

A **course** is a catalog entry (ENG 201). A **section** is one scheduled
meeting of a course this term (ENG 201-01, ENG 201-02). They never stand in
for each other:

| Concept | Belongs to | Used by |
|---|---|---|
| title, level | course | prerequisite depth, ordering, reports |
| prerequisites, coreqs, TakeTogether | course | take-together pairs |
| qualifications (who can teach it) | course | `instructorQualified` |
| enrollment, slot group, room features, instructor pin | section | unary constraints, pruning |
| time slot, room, instructor (the solver's choice) | section | everything in the schedule |
| ConflictGroups | section | `conflictGroup` |

Consequences:
- **The prerequisite graph covers every course in the catalog**, offered
  this term or not. If ENG 201 isn't offered this term, ENG 202 and ENG 350
  are still recognized as take-together, because the graph still contains
  201. Pairs are then scored only between courses that have sections.
- **Course-level rules aggregate over sections.** Take-together overlap is
  a fraction over section pairs; section spread compares sections of the
  same course.
- **Validation** checks that every `Sections.course`, `Prerequisites`,
  `TakeTogether`, `Qualifications` and `Rooms.restrictedTo` entry names a
  course on the Courses tab. A course with no sections this term is fine (not offered).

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
| `roomCapacity.ts`       | unary  | Room capacity >= section enrollment                      |
| `roomFeatures.ts`       | unary  | Room has every feature the section requires              |
| `roomRestriction.ts`    | unary  | Room is open to any course, or lists the section's course in `restrictedTo` |
| `instructorQualified.ts`| unary  | A pinned section is taught by its pin (who counts as qualified); any other section by an instructor qualified for the course |
| `instructorAvailable.ts`| unary  | Slot doesn't overlap any of the instructor's unavailable slots (judged by time, not slot id) |
| `blackoutNever.ts`      | unary  | Slot doesn't touch a `Never` blackout window             |
| `roomClash.ts`          | binary | No two sections in the same room in overlapping slots    |
| `instructorClash.ts`    | binary | No instructor in two overlapping slots                   |
| `conflictGroup.ts`      | binary | Sections in the same group don't overlap                 |
| `instructorMaxLoad.ts`  | global | Instructor teaches <= `maxSections`                      |

### Soft constraints (weighted penalties; weights from Settings)

| File                      | Penalizes                                                |
|---------------------------|----------------------------------------------------------|
| `primeTime.ts`            | Section placed in a non-prime-time slot                  |
| `blackoutAvoid.ts`        | Section placed in a slot touching an `Avoid` blackout window |
| `instructorPreference.ts` | Instructor teaching outside their preferred slots        |
| `roomFit.ts`              | Wasted seats (small class in a big hall)                 |
| `sectionSpread.ts`        | Multiple sections of one course at the same time         |
| `takeTogetherOverlap.ts`  | Overlap between courses a student could take in the same term (see "Student pathways") |

What each soft rule counts (unweighted `Violation.cost`):

| Rule | Scope | One violation per... | Cost |
|---|---|---|---|
| `primeTime` | unary | section in a slot not marked prime time | 1 |
| `blackoutAvoid` | unary | section touching any `Avoid` window (the message names the first) | 1 |
| `instructorPreference` | unary | section whose slot is not one of its instructor's preferred slots (exact slot, unlike unavailability's time overlap; an instructor with no preferences is never penalized) | 1 |
| `roomFit` | unary | section in a room with empty seats | the empty fraction, (capacity - enrollment) / capacity, 0-1 |
| `sectionSpread` | binary | pair of sections of one course whose slots overlap | 1 |
| `takeTogetherOverlap` | binary | overlapping pair of sections of a take-together course pair A, B | weight(A, B) / (\|A\| x \|B\|), with \|A\| = A's sections this term; summed over a course pair, the formula in "Student pathways" |

Priority -> weight: `Off = 0`, `Low = 1`, `Medium = 5`, `High = 20`.
Take-together overlap and blackout-avoid default to `High`; the others
default to `Medium`. An `Off` rule is skipped entirely (the checker does
not report it). **Schedules are compared in order, not with a big
multiplier:** total hard cost first, and weighted soft cost only to break a
tie. So no soft total, however large, outweighs one hard violation, without
needing an upper bound on soft cost; M4 ranks options the same way.

All constraints share one interface (roughly):

```ts
interface Constraint {
  id: string;
  kind: "hard" | "soft";
  scope: "unary" | "binary" | "global";
  /** Whole schedule, written for obviousness, not speed. Used by the checker. */
  check(schedule: Schedule, problem: Problem): Violation[];
  /** Cost of the terms involving one section only. Used by the solver. */
  localCost(section: SectionId, value: Value, schedule: Schedule, problem: Problem): number;
}
```

Why two methods: local search tries thousands of moves, and re-scoring the
whole schedule for each one is O(n^2) per move, which is far too slow.
`localCost` only looks at pairs involving the moved section (O(n)).

- **`localCost(s, value, schedule)`** is the total cost of the violations
  that would involve `s` if it were placed at `value`, with every other
  section where `schedule` has it (`s`'s own entry is ignored).
- **Agreement rule** (tested for every constraint): summing `localCost`
  over all placed sections equals summing, over `check()`'s violations,
  each violation's cost times the number of sections it names. (A clash
  between two sections shows up in both sections' `localCost`.) So the
  fast path can never silently disagree with the straightforward one.
- **`Problem`** (built once by `io/buildProblem.ts` from the validated
  input) holds the input, lookups by id, and a few precomputed tables
  (which slots overlap, each section's conflict groups, course depths, the
  take-together pair weights and each course's section count).
  `check()` uses only the input and the id lookups, working anything else
  out the obvious way; `localCost()` may use the tables for speed. A table
  built wrong then makes the two disagree instead of hiding in both.
- **Cost units:** each hard violation costs 1, except `instructorMaxLoad`,
  which costs the number of sections over the limit; an unscheduled
  section (reported by the checker) also costs 1, so repair may trade one
  for a clash. *(Revisit after M3 runs on real data: making unscheduled
  cost more may give better best-effort schedules.)* Soft costs are in the
  table above, weighted by Settings, and compared only after hard costs.
- **Factories:** a unary and a pair factory build every rule from one
  question (`problemWith`), hard or soft; a soft rule's answer may carry a
  cost other than 1. The hard factories are thin wrappers.

## Student pathways: take-together spread

**The problem.** Say ENG 101 is a prerequisite for both ENG 201 and ENG 350.
Putting 101 at 9:00 and both 201 and 350 at 10:00 breaks no rule, but a
student who just finished 101 can't take both 201 and 350. Putting 101 and
201 at 9:00 and 350 at 10:00 is better: nobody takes 101 and 201 in the same
term, so that overlap costs nothing. A prerequisite can safely share a slot
with the courses that require it, but courses that share a prerequisite
should *not* overlap.

**The rule.** Two courses can be taken in the same term unless one is an
ancestor of the other in the prerequisite graph. Everything below is
computed from **ancestor sets** and **depths**, never from which
prerequisites happen to be listed directly. So a catalog that lists full
chains (`101 201 301 -> 302`) and one that lists only the most recent
prerequisite (`301 -> 302`) produce exactly the same pairs and weights.

**Graph facts** (`model/prereqGraph.ts`):

1. Build a directed graph from the Prerequisites tab (`requires -> course`).
   Redundant links are harmless. Validation reports any cycle with its
   path, e.g. *"ENG 201 -> ENG 350 -> ENG 201"*.
   - **Coreqs share a node.** Courses linked by `coreq` rows (one row links
     both ways) are merged into one node with the union of their
     prerequisites, since a student taking one is taking the other. From
     `BIO 101 -> BCHM 101`, `CHEM 101 -> BCHM 102` and
     `BCHM 101 <-> BCHM 102` (coreq), the node {BCHM 101, BCHM 102}
     requires both BIO 101 and CHEM 101. Every course in a node gets the
     node's ancestors, depth and component.
   - A coreq pair where one course also requires the other is reported on
     its own, e.g. *"BCHM 101 is a corequisite of BCHM 102, but BCHM 102
     also requires it"*, instead of as a cycle.
2. **Ancestor set** of each course: everything reachable backwards (DFS).
3. **Depth** of each course: the length of the *longest* prerequisite chain
   leading to it, with a floor taken from the course's `level`:

   ```
   depth(c) = max( floor(c),  1 + max(depth(p) for each prerequisite p) )
   floor(c) = max( level(c) - 1, 0 )
              (a course with no prerequisites has depth = its floor)
   ```

   - Levels follow year of study: not given = `0`, `Freshman = 1`,
     `Sophomore = 2`, `Junior = 3`, `Senior = 4`, `Graduate = 5`. The floor
     subtracts 1 so that first-year and unlabeled courses both start at
     depth 0.
   - `level` handles class-standing prerequisites ("junior standing or
     above") the way a prerequisite chain would, and it flows downstream: a
     course requiring a `Junior`-level course gets depth >= 3.
   - The longest chain is unaffected by redundant links; the shortest would
     not be.
4. **Component** of each course: courses connected by any prerequisite
   links, in either direction. Cross-department prerequisites (MATH 151 ->
   PHYS 201) join components, which is correct.

**Pair classification** (`model/takeTogetherPairs.ts`), for courses A and B:

| Class | When | Overlap |
|---|---|---|
| **Explicit take-together** | coreq, or same TakeTogether group | penalized, full weight (the admin said so; overrides everything else) |
| **Sequential** | A is an ancestor of B, or vice versa | free |
| **Take-together** | same component, neither is an ancestor of the other | penalized, weighted (below) |
| **Neutral** | different components, including **islands** (courses with no prerequisite links, like a one-off seminar) | neither penalized nor rewarded |

**Pair weight:**

```
gap        = |depth(A) - depth(B)|
weight     = 2^(-gap) * (1 + max(depth(A), depth(B)))
             (explicit pairs: gap is treated as 0)
```

- **`2^(-gap)` (closeness):** courses at the same depth (siblings, like
  202/301/350) are the likeliest to be taken together. Each level apart
  halves the weight.
- **`1 + max depth` (seniority):** the students who feel a pair's conflict
  are those eligible for the deeper course. Seniors and graduate students
  have the least flexibility and the fewest alternatives, so their conflicts
  cost more. Depth (with the `level` floor) is the university-neutral
  stand-in for course numbers, since numbering conventions (100- vs.
  1000-level, letter codes) vary.

**Cost** (`constraints/soft/takeTogetherOverlap.ts`): for each take-together
pair of courses A and B,

```
overlap(A, B) = (number of overlapping (A-section, B-section) pairs) / (|A sections| * |B sections|)
cost(A, B)    = weight(A, B) * overlap(A, B)
```

- Single-section courses have overlap 0 or 1.
- If ENG 202 has 3 sections and one of them overlaps ENG 350, the overlap is
  1/3, since students can still pick another section: cost 3 x 1/3 = 1.
  (ENG 201 would not do: it is a prerequisite of 350, so that pair is
  sequential and free.)
- A fraction gives the search a gradient to follow and is easy to check by
  hand.

**Worked example:** a 9-course English pathway, classified pair by pair and
solved by hand, is in [docs/examples/eng-pathway.md](examples/eng-pathway.md).
It is also the `samples/tiny` dataset and the reference for this feature's
tests.

**No reward for overlapping sequential pairs.** When time slots are scarce
(prime time makes them scarcer), some overlap is unavoidable. Because only
take-together overlaps cost anything, the solver puts unavoidable overlaps
on sequential or unrelated pairs by itself, so prerequisites get "buried"
under the courses that need them without any extra rule.

**Transparency:**
- The Review step lists every derived pair with its class, weight and
  reason, e.g. *"ENG 202 & ENG 350: take-together, weight 3 (neither
  requires the other; both depth 2)"* or *"ENG 101 & ENG 301: may share a
  time (ENG 301 requires ENG 101 via ENG 201)"*.
- Violations read like *"ENG 201-01 and ENG 350-01 both meet MWF 10:00.
  Students who have completed ENG 101 can't take both."*

## Solver pipeline

Each step is its own file in `src/solver/`; `solve.ts` only orchestrates.

1. **`prune.ts`: node consistency.** Try every (slot, room, instructor)
   combination for each section against every unary constraint's
   `localCost`, and keep the ones that break none. The plain way on purpose:
   obviously correct, and the counts fall straight out. A removed value is
   counted once, under the **first** constraint it breaks in
   `HARD_CONSTRAINTS` order, so the counts add up (*"360 options -> 24
   (300 room too small, 36 instructor unavailable)"*). A section left with
   an empty domain is reported immediately as **unplaceable** with the
   reason (e.g. *"CS-101-01: no room seats 250"*) and is left unscheduled.
2. **`backtrack.ts`: backtracking + forward checking**, with ordering
   from `ordering.ts`:
   - **Domains:** each section's pruned values sit in a fixed list; its
     live domain is a list of positions in it. Each assignment makes new,
     filtered lists, and backtracking simply returns to the old ones (no
     undo log). Replace with an undo log only if a real sample is slow.
   - **Forward checking:** after placing a section, remove from every
     unplaced section the values that would now break a binary constraint
     with it, and, once an instructor reaches `maxSections`, every value
     using that instructor. It asks the constraints' own `localCost`, so no
     rule is written twice. Invariant (tested): every value left in an
     unplaced domain has zero hard `localCost` against the partial
     schedule.
   - Forward checking and MRV can each be switched off, for M7's
     comparison of plain backtracking vs. +FC vs. +MRV.
   - **Restarts (`restarts.ts`):** on real data an attempt either finishes
     in one clean pass or is trapped by an early choice it never revisits
     (an instructor's last slot given to a section someone else could
     teach). So the search runs in attempts, each with its own seed (drawn
     from the option's RNG, so still repeatable) and a cap on checks that
     grows by half each time, all within the option's budget. It stops at
     the first complete attempt, or when an attempt is exhausted (it tried
     everything; a restart cannot do better).
   - **MRV:** pick the section with the fewest remaining values.
   - **Deepest course first:** break ties by course depth, highest first.
     Deep courses have the fewest sequential partners (fewest free
     overlaps) and the most expensive conflicts, so they're the most
     constrained and get first pick of slots. Shallow courses like 101 can
     overlap almost anything for free, so they go last and fill the gaps,
     which is how prerequisites end up "buried."
   - **Degree:** then by how many other sections it could clash with:
     sharing a conflict group, a possible room or a possible instructor,
     with some possible slots overlapping. Worked out once after pruning;
     it does not change during the search.
   - **Final tie-break:** course id, then section id. No random ordering of
     sections.
   - **Value order: lowest soft cost first** (via `localCost`), with seeded
     random tie-breaks so different options explore different schedules.
     Good schedules appear early. `ordering.ts` takes the scoring function
     as a parameter: in M2 (no soft constraints yet) every score is 0, so
     the order is a seeded shuffle; M3 passes `cost.ts`. Only a restart
     run's **first** attempt orders by soft cost: distinct scores would
     otherwise give every attempt the same order and the same trap, so
     later attempts use the plain seeded shuffle and leave soft quality to
     `minConflicts.ts`. Measured on the EWU terms (20 seeds): soft ordering
     does not trap more attempts (slightly fewer), costs about 3% more
     checks, and cuts the soft cost of a finished attempt by a quarter to
     two-fifths. Scoring a value counts as a check. (Full LCV, "the value that
     removes the fewest neighbour options", is a stretch goal: with
     thousands of values per section it is expensive.)
   - **Budget:** counted in **checks**, never in time, so the same input
     and seed always stop at the same point. A check is one test of one
     value: trying it for a section, or forward checking re-testing it in
     an unplaced section's domain. Checks track running time at any
     problem size, where a step's cost grows with the number and size of
     the domains. (Steps, one per value tried, remain the trace's unit.)
     The default comes from a target time measured on a budget laptop:
     about 10 seconds per option at worst, 5 for the search and 5 for the
     repair, each with its own check budget, because a repair check (all
     17 rules asked) costs about 27 times a search check. The numbers live
     in `solver/limits.ts` with every other tunable solver limit. Time
     never stops a solve: the admin can stop the worker and keep the
     options finished so far ("Multiple results", Stopping early).
   - **Out of budget, or nothing left to try:** return the partial
     schedule with the most sections placed, with a status (`complete`,
     `outOfBudget` or `exhausted`). Backtracking never skips a section, so
     the ones left out are the last in the ordering (the shallow courses);
     `minConflicts.ts` (M3) repairs that.
3. **`minConflicts.ts`: local search.**
   - If backtracking found a full schedule: improve the soft cost while
     keeping all hard constraints satisfied (never accept a move that adds
     hard cost).
   - If backtracking ran out of budget or was exhausted: start from its
     best partial schedule and minimize the cost (hard first, then soft);
     unscheduled sections count as conflicted, so placing them is a move.
   - **A move:** pick a seeded-random section involved in a violation (hard
     ones first, then soft), or, with chance `REPAIR_WALK_CHANCE`, any
     placeable section: the move that unblocks an improvement can belong to
     a section with no cost of its own (a free course in a room another
     section needs). Try every value in its pruned domain (one
     check each, scored with `localCost` through `cost.ts`), and take the
     best, ties broken by the seed; moves that leave the cost unchanged
     are allowed, to cross flat stretches. Unplaceable sections stay
     unscheduled (only pruned domains are used).
   - **Stops** at zero cost, when the repair budget is spent, or after
     `REPAIR_STALL_MOVES_PER_SECTION` x sections moves without a new best.
     Returns the best schedule seen, and one `repair` trace event per move.
   - **Several runs (`solve.ts`):** one repair can end in a local minimum
     that no single move escapes, so search-then-repair runs up to
     `REPAIR_RUNS` times, each from its own seed, keeping the best; it
     stops early at zero cost or when a budget is spent.
4. **Result** (`solve.ts`): the schedule, its real cost (as the checker
   scores it; never the diversity penalty of "Multiple results"), the winning run's
   search status, the checks, steps, attempts and runs used, the
   unplaceable sections, the trace (pruning, then the winning run's search
   and repair), and every remaining violation, each
   marked *needs admin review*. The violations come from
   `checkSchedule`, never from the solver's own bookkeeping, so what the
   admin sees is always the independent check. Zero violations is the
   happy path, not the only acceptable one.

Course depth (for deepest-first ordering) reaches the solver as a
`depthOf` map in `Problem`, built by `buildProblem` from the prerequisite
graph.

**Determinism:** all randomness goes through a seeded RNG (`util/rng.ts`).
Same input + same seed => same output, so any run can be reproduced and
hand-checked.

## Multiple results

The solver's output is never final: an expert reviews it and a department
meeting decides. So instead of one answer, the solver returns **several
distinct options** (default 3, admin-adjustable) for the meeting to work from.
Even when many conflict-free schedules exist, a choice between real
alternatives is more useful than a single take-it-or-leave-it answer. This is
where extra compute time pays off for the user.

**What counts as different** (`compare/diffSchedules.ts`, `differs`): a
section whose slot or instructor changed, or that is placed in one option
and not the other. A room-only change does not count: to a meeting, the
same course at the same time with the same instructor is the same
schedule, and rooms of one size are often interchangeable (every EWU room
has the stand-in capacity 40), so counting rooms would let options "differ"
by room shuffles alone. Measured on the EWU terms, counting rooms makes
nearly every section of any two results "differ". This one definition is
used by the diversity penalty, the 10% rule and "Differs from #1", so they
always agree. `diffSchedules` still lists room changes, for a compare view.

How (`solver/solveMany.ts`, orchestrating the single-run `solve.ts`):

1. **Solves run one after another, from a running seed counter:** the
   batch's first solve uses the base seed `s`, the next `s + 1`, and so on,
   whether a result is kept or discarded. (A kept option cannot be rebuilt
   alone from its seed: its penalty depends on the options before it. The
   batch as a whole is reproducible.)
2. **Every solve after the first carries a diversity penalty**
   (`solver/diversity.ts`): a soft cost of `DIVERSITY_WEIGHT` (1) for each
   section placed where some kept option has it (by `differs`), charged
   once however many options it repeats. It joins the soft cost the
   search orders values by and the repair minimizes (a section it charges
   counts as conflicted, so repair moves it even from a schedule with no
   real cost), and the solve's runs are compared by real cost plus
   penalty.
   - **It steers; it is not a rule.** The checker never reports it, and it
     is never part of an option's reported cost, ranking or Results table.
   - **Its size:** 1 per section, one Low violation's worth, below one
     whole Medium (5) or High (20) violation, so it never gives up a whole
     Medium or High violation for novelty. Soft costs come in fractions
     (a room fit of 0.2 at Medium is also 1), so it can trade fractions of
     one; measured, real soft cost moved only within the seed-to-seed
     noise.
3. **Too close is discarded:** a result that differs from *any* kept
   option in fewer than `OPTION_MIN_DIFFERENCE_PERCENT` (10%) of the
   sections, rounded up and never fewer than 1, is discarded and the next
   seed tried. Discarded results do not join the penalty. The batch stops
   with N options or after `OPTION_SOLVES_PER_OPTION` x N solves (2N:
   about a minute at worst for 3 options); if it has fewer than N, it
   returns them with a plain-language `shortfall` saying why.
4. **Rank** options by real cost (hard, then soft, `compareCost`); ties
   keep the order they were built in. "Differs from #1" is measured
   against the option ranked first. An option with hard violations is
   still returned (it may be the best there is).
5. **Check each option independently** with the checker (each is a full
   `solve`, with its own violations and trace).

Options run one after another in the Web Worker, with progress shown
("Building option 2 of 3...") and each solve with its own search and
repair budgets. The whole batch is deterministic: same input + same base
seed => same set of options, in the same order (tested, including a batch
with discards).

**Stopping early (M5):** there is no hard time limit. While a batch runs,
the Results step shows "Building option k of N..." and a Stop button. The
worker posts each option as it is finished (it cannot read messages
mid-solve, but can send them); Stop ends the worker at once and keeps the
options already posted, ranked exactly as a finished batch ranks them,
with "Stopped after k of the N options asked for" (or "before the first
... was finished"). Options are posted only when finished, and the
message records where the batch stopped, so same input, base seed and
stopping point => same result. The option being built when Stop is
clicked is lost.

*(Stretch, designed: a check-in banner. After a threshold, a banner (not a
pop-up, so the progress stays visible) offers to show the results so far,
keep improving for up to another 60 seconds, or keep going until the
batch finishes; the solver keeps running while the admin decides, so the
time spent deciding is free solve time, and the banner says when it will
ask again. It was planned as M5 core and moved to stretch to keep the
first UI minimal; Stop already gives the admin the last word. A further
stretch: a keep-improving mode in which extra time buys runs beyond the
check budgets.)*

**Measured** (2026-12-08, on battery; sections different from option 1,
median over seeds):

| | plain reseed | with the penalty (1) | penalty 5 | most possible |
|---|---|---|---|---|
| tiny (5 or 4 slots) | 7-8 of 9 | 9 | 9 | 9 |
| EWU fall | 24 of 46 | 31 | 32 | 35 |
| EWU winter | 19 of 44 | 25 | 26 | 33 |
| EWU spring | 24 of 48 | 35 | 36 | 39 |

Plain reseeds are already far apart on real data (17-67% over 135 pairs of
seeds, none under 10%), so the 10% rule guards small or tight problems: on
`impossible.json` (two usable slots) different seeds can give the identical
schedule, and batches discard and retry. The "most possible" column is the
sections with more than one possible slot and instructor after pruning;
the rest can never differ. On tight problems the options' real costs
spread out (`impossible.json`: soft 90, 120, 140), since the cheapest
schedules are near-copies of each other.

What the admin sees (Results step):

| Option | Hard violations | Take-together | Prime-time | Instructor pref. | Room fit | Section spread | Differs from #1 |
|--------|-----------------|---------------|------------|------------------|----------|----------------|-----------------|
| 1      | 0               | 0             | 3          | 1                | 12       | 0              | -               |
| 2      | 0               | 1.5           | 5          | 0                | 9        | 1              | 41 sections     |
| 3      | 1 (!)           | 0             | 1          | 0                | 8        | 0              | 57 sections     |

Clicking an option opens its timetable, violations and "why here?".
"Download all" produces one workbook with a tab per option plus a summary tab.

**Against a published timetable (M5, for the demo):** the bundled EWU
samples carry the timetable the department actually published. It is
scored like an option (same checker, same priorities) and gets a row of
its own above the options, a "Differs from published" column counts each
option's sections with a new time or instructor (`differs`, so rooms
alone don't count), and each option's grid marks those sections with
`*`. It can be opened like an option, with its own "why here?" and
violations. Uploaded files have no published timetable (an optional tab
for one could come with the workbook format).
*(Stretch: a compare view that highlights the sections that differ between
two options.)*

## Transparency

- **Trace (`trace/trace.ts`).** Structured events:
  `{ step, phase, event: "prune" | "assign" | "backtrack" | "repair", section, value, reason, count }`.
  Pruning is summarized: one `prune` event per section and constraint,
  with `count` values removed. The search records one event per
  assignment and per backtrack, so the budget also bounds the trace;
  values removed by forward checking are not logged one by one. The UI
  shows a summary; the full trace downloads as CSV.
- **"Why here?" per section.** E.g. *"360 options -> 24 after pruning
  (300 room too small, 36 instructor unavailable). Chosen: TR 10:30, Room
  B12, Dr. Lee. Soft cost 0."*
- **Checker (`checker/checkSchedule.ts`).** Takes the input and the output
  schedule and recomputes every violation from scratch using each
  constraint's plain `check()`, never the solver's fast `localCost` path or
  any solver state. It also reports every section left without a value as
  *unscheduled* (the constraints only judge placed sections), so a partial
  schedule never looks clean. Soft violations are reported too, unweighted,
  except for rules set to `Off`. It is both the user-facing proof and the
  main testing tool. **Built before the solver.**

## User interface (3-step wizard)

One step is shown at a time, under a "Previous | Step 2 of 3: Review |
Next" bar that stays at the top while the page scrolls. Loading moves on to
Review, and Solve to Results; Next goes only to a step with something to
show; on Load it loads the sample shown in the list, as Load sample does,
so a demo flips between samples with back, pick, Next. Every step stays
in the page, hidden, so going back from Results to Review keeps the
priorities, the filters and the option shown; loading (Next on Load
included) stops a running batch and starts Review afresh.

1. **Load**: a bundled sample (tiny, the three EWU terms, the
   over-constrained example), an uploaded JSON file in the samples' shape,
   or the template to download (tiny.json). M6 adds the workbook: read a
   filled one, download the template.
2. **Review**: validation results in plain language (errors block Solve;
   notes say what was filled in); the derived course pairs with their
   class, weight and reason, for the courses offered this term only (a
   real catalogue has over 13,000 pairs, a term about 900), heaviest
   first; soft-constraint priorities with Off/Low/Medium/High menus,
   filled in from the file; the number of options (1-10, default 3) and
   the seed (0-999999, default 1). Solve is off while a batch runs.
3. **Results**: options summary table (see "Multiple results"); for each
   option one timetable grid (days across, start times down, so slots of
   different lengths that start together share a row) with a filter by
   room / instructor / course, violations list (hard in full, soft
   collapsed), "why here?" on click; download one option or all of them
   (spreadsheet) and the traces (CSV) in M6.

## Project layout

```
src/
  model/        types.ts, weeklyTime.ts, slotOverlap.ts, prereqGraph.ts, takeTogetherPairs.ts
  io/           readWorkbook.ts, cells.ts, tabs.ts, validateCatalog.ts, validateTerm.ts,
                validateInput.ts, buildProblem.ts, writeSchedule.ts
  constraints/  constraint.ts, hardConstraints.ts
    hard/       slotGroup.ts, roomCapacity.ts, roomFeatures.ts, roomRestriction.ts,
                instructorQualified.ts, instructorAvailable.ts, blackoutNever.ts, roomClash.ts,
                instructorClash.ts, conflictGroup.ts, instructorMaxLoad.ts
    soft/       primeTime.ts, blackoutAvoid.ts, instructorPreference.ts, roomFit.ts,
                sectionSpread.ts, takeTogetherOverlap.ts
  solver/       prune.ts, ordering.ts, backtrack.ts, restarts.ts, minConflicts.ts, cost.ts, solve.ts,
                diversity.ts, solveMany.ts, limits.ts (every tunable solver number)
  compare/      diffSchedules.ts
  checker/      checkSchedule.ts
  trace/        trace.ts
  util/         rng.ts, maps.ts
  testing/      shared test helpers (catalog.ts); excluded from coverage
  ui/           React components for the wizard
  worker/       solver.worker.ts
samples/        tiny (hand-solvable), ewu-* (a real department, 2025-26), impossible (over-constrained),
                department (~200 sections)
docs/           PLAN.md, examples/ (hand-worked reference cases: eng-pathway, ewu-2025-26)
```

## Scope for a one-week build

The plan is sized for about a week. Everything above is **core** unless
marked stretch.

**Where the complexity actually is:**

| Area | Size | Risk | Notes |
|---|---|---|---|
| Student pathways | ~200 lines, pure functions | Low | Fully specified; hand-worked test oracle already exists |
| Constraints (17 files) | ~20-40 lines each | Low | Mostly one-liners over precomputed tables |
| Backtracking + FC | Medium | **Medium** | Keep domains as index arrays; optimize only if the department sample is slow |
| Min-conflicts | Medium | **Medium** | Must use `localCost`, never whole-schedule re-scoring |
| UI (React, new to you) | Largest | **High** | Plain tables and one grid; no compare view |
| `.xlsx` I/O | Small with a library | Low | Read: workbook -> rows -> same shape as the JSON samples |

**Cut to stretch** (each is independent and can be added later):
- Compare-two-options view.
- Full LCV value ordering (soft-cost ordering is used instead).
- Multi-component courses (see "Known simplifications").
- Report experiments beyond the two core ones.

**Build order:** samples are written as **JSON first**, in the same shape
the workbook reader produces. That way the whole solver can be built and
tested before any spreadsheet or UI code exists.

Milestones, the suggested day for each, and their progress live in
[ROADMAP.md](../ROADMAP.md).

Target scale: department level (50-300 sections), producing 3 options in
reasonable time. Whole-university runs are a stretch goal.

## Known simplifications

- **Cross-listed (stacked) courses** that meet together, such as an
  undergraduate and a graduate course taught in one room at one time
  (CSCD 467/567), are entered as **one section** under one of the courses.
  Separate sections would always clash, since they share a room, an
  instructor and a time. The other course keeps its catalogue entry
  (prerequisites, pairs) but has no sections of its own.
- **Several campuses** are handled with no special code: each room has its
  campus as a feature (`cheney`, `spokane`) and each section requires its
  campus. Travel time between campuses is not modeled, so an instructor
  could be given back-to-back slots on two campuses.
- **Labs** are entered as their own sections (same course properties,
  their own `slotGroup`). To keep a lab off its lecture's time, put both in a
  ConflictGroup -- no special code needed.
- **Multi-component courses** (lecture + lab sections under one course):
  take-together overlap treats all of a course's sections as alternatives,
  but a student needs one of *each* component. That under-counts conflicts
  for such courses (e.g. 1/2 instead of 1). *Stretch fix:* an optional
  `component` column on Sections, with overlap summed per component pair.
- **Unplaceable sections** (empty domain after pruning) are reported, not
  forced. The fix is a data change the admin makes.
- **Either/or prerequisites** ("ENG 201 requires ENG 101 *or* ENG 102") are
  treated as if both were required. That marks 102 & 201 as sequential even
  though a student who took 101 could take 102 and 201 together. If it
  matters, put the pair in a TakeTogether group.
- **Islands and separate components are neutral.** Courses with no
  prerequisite link to each other (e.g. first-year gen-eds, one-off
  seminars) are only paired if the admin lists them in a TakeTogether group.
  This includes a course whose only requirement is class standing: its
  `level` raises its depth (and so its place in the ordering), but it stays
  neutral until it is put in a TakeTogether group.
- **Weights come from graph shape, not enrollment.** The solver doesn't
  know how many students actually take both courses. Weighting by real
  enrollment data is a possible later addition.
- **No timing preference between coreqs.** Coreqs are kept from
  overlapping (explicit take-together) but not pulled toward each other.
  A lab usually wants to sit close to its lecture (same start on other
  days, back-to-back on shared days), but not always: an orchestra
  rehearsal coded as a lab of a theory course is often held late at night.
  A `coreqProximity` soft constraint is a stretch item. First real data
  ([ewu-2025-26.md](examples/ewu-2025-26.md)): in one department's three
  published terms, 29 of 51 labs meet at the same hour as their lecture on
  the other days, and the rest are one long block on a single day.
- **Names match exactly** (after trimming; feature names also ignore case).
  `Rm 123` and `Room 123` are different rooms. Fuzzy matching with "did you
  mean...?" suggestions is a possible later addition.
- **Every cell is explicit.** There is no Defaults tab for university-wide
  assumptions (standard class length, a standard meeting pattern such as
  MWF/TR, a default slot group for Sections). The TimeSlots tab already
  records the school's standard schedule once and is reused every term, so
  the main cost is filling in `slotGroup` on each section. A filled-in
  default must never be silent: if added (stretch), validation fills blanks
  before anything else runs and the Review step lists every value it filled.
  The planned spreadsheet generator tool may be the better home for this.

## Open decisions (for later milestones)

- Spreadsheet library for `.xlsx` I/O (SheetJS vs. ExcelJS) -- decide in M6;
  CSV is the fallback.
- The 10% minimum difference between options: kept at 10% in M4 (on the
  EWU terms results are 17-67% apart even without the penalty, so it never
  binds there; see "Multiple results"). Revisit on `samples/department`
  (M6) if options there look too alike.
