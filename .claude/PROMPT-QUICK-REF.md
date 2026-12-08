# Prompt Quick Reference

**Purpose:** Copy-paste prompts for common scenarios. Keep this file open during development sessions.

**Markdown Preview:** ctrl+shift+v

---

## Quick Navigation

| Scenario | Prompt |
|----------|--------|
| Start session | [Session Start](#session-start) |
| Start a milestone | [Milestone Start](#milestone-start) |
| Quick sync (~10 exchanges) | [Quick Checkpoint](#quick-checkpoint) |
| After compaction (~20 exchanges) | [Full Checkpoint](#full-checkpoint) |
| AI seems confused | [Context Recovery](#context-recovery) |
| Build feature | [Feature Implementation](#feature-implementation) |
| Test disagrees with oracle | [Oracle Mismatch](#oracle-mismatch) |
| Fix bug | [Bug Fix](#bug-fix) |
| Create docs | [Create Documentation](#create-documentation) |
| Create AI context | [Create AI Context File](#create-ai-context-file) |
| Create code | [Create Source Code](#create-source-code) |
| AI made a mistake | [Correction Prompts](#correction-prompts) |
| End session | [Session End](#session-end) |
| Check status | [Status Check](#status-check) |
| File audit | [Verify File Organization](#verify-file-organization) |
| Coverage gap | [Find Untested Code](#find-untested-code) |
| Refactor | [Refactor Code](#refactor-code) |
| Pre-commit | [Pre-Commit Check](#pre-commit-check) |
| What next? | [Read Roadmap](#read-roadmap) |

---

## How These Prompts Handle Compaction

Claude Code compacts frequently in long sessions. These prompts are tiered to manage that:

- **Session Start** does NOT re-read context files (CLAUDE.md handles that on startup). It just asks for a status report and sets the tone.
- **Quick Checkpoint** is lightweight. No file re-reads. Just inline reminders and a test run. Use this every ~10 exchanges.
- **Full Checkpoint** re-reads PROJECT-CONTEXT.md only (not FILE-ORGANIZATION.md, which is rarely needed mid-session). Use this after you see a compaction happen, or every ~20 exchanges.
- **Context Recovery** is the nuclear option. Re-reads everything. Use only when the AI is clearly confused about the project or ignoring rules.

**Rule of thumb:** If the AI is still following the rules, use Quick Checkpoint. If it starts forgetting rules or tone, use Full Checkpoint. If it's gone off the rails, use Context Recovery.

---

## Pro Tips

### Keep This File Open

- Open in split view while working
- Ctrl+F to search for scenario
- Copy prompt, paste in AI chat
- Modify `[placeholders]` as needed

### VS Code Snippets

Create snippet for your project:
1. File > Preferences > Configure User Snippets
2. New Global Snippets file: "CourseCorrection-prompts"
3. Add snippets for your most-used prompts

---

## Session Start

**When:** Beginning of every new session. CLAUDE.md has already loaded the context files.

```
Hey! I'm working on Course Correction. CLAUDE.md should have loaded
the context files already.

Run npm run test:coverage and give me a quick status:
- What milestone are we in, and what's the next unchecked item?
- How many tests, all passing? Is coverage at or above 80%?
- Any uncommitted changes? What branch are we on?
- Does the project match ROADMAP.md?

Keep things conversational -- you're my pair-programming partner, not
a terminal. Explain your thinking in plain language.

If you write code, keep it in small pieces and walk me through each
one. I need to be able to maintain all of it myself.

Let's work on: [your goal]
```

---

## Milestone Start

**When:** Starting a new milestone in ROADMAP.md.

```
We're starting [milestone, e.g. M1 - Data model and checker].

Read the M[n] section of ROADMAP.md and the matching sections of
docs/PLAN.md. Then:
1. List the items in the order you'd build them, and why that order.
2. For each one, which oracle or test proves it's done?
   (samples/, docs/examples/, the checker, an invariant)
3. Anything in PLAN.md that's ambiguous or that we need to decide
   before we start? (Check Open Decisions in PROJECT-CONTEXT.md.)

Don't write any code yet. Let's agree on the plan first.
```

---

## Quick Checkpoint

**When:** Every ~10 exchanges. Lightweight, no file re-reads.

```
Quick checkpoint before we keep going.

Run npm run test:coverage -- anything broken or under 80%?

Quick reminders (no need to re-read files):
- Tests before code; the checker and oracles are the source of truth
- No React or DOM imports in the solver core
- All randomness through src/util/rng.ts
- Files go where FILE-ORGANIZATION.md says
- No emojis, ASCII only
- If you write code, walk me through it

Let's continue with: [next task]
```

---

## Full Checkpoint

**When:** After you see a compaction happen, or every ~20 exchanges.

```
I think context just got compacted. Let's get back on track.

Re-read .claude/PROJECT-CONTEXT.md to restore the development rules.

Then give me a quick summary:
- What have we accomplished this session?
- Are all tests still passing? Run npm run test:coverage to check.
- Any files we created in the wrong location?
- Any code you wrote that you haven't walked me through yet?
- What's left to do?

Tone check: keep things conversational. You're my pair-programming
navigator. Explain your thinking, suggest approaches, and keep me
in the loop.

Let's continue with: [next task]
```

---

## Context Recovery

**When:** The AI is clearly confused -- ignoring rules, wrong tone, forgetting project details.

```
I think you've lost a lot of context. Let's do a full reset.

Please re-read these files in order:
1. .claude/PROJECT-CONTEXT.md
2. .claude/FILE-ORGANIZATION.md

Then run npm run test:coverage and confirm:
- You understand the testing and coverage requirements
- You understand the file organization rules
- You understand the hybrid authorship rules (you can write code,
  but I have to understand and be able to maintain it)
- You'll ignore everything in .claude/Sample TS Project/
- You'll keep the tone conversational and explain things in
  plain language

What milestone are we in, and what were we working on?
```

---

## Feature Implementation

**When:** Asking AI to help build a new feature

```
I want to work on [feature name].

First, read the section of docs/PLAN.md that covers it.

Walk me through the approach:
1. What test should we write first? Is there an oracle it should
   match (samples/tiny.expected.json, docs/examples/eng-pathway.md)?
2. Are there invariants we should test? (determinism, check() vs.
   localCost(), equivalent prerequisite lists)
3. Where should the files go? (Check FILE-ORGANIZATION.md)

Remember the testing philosophy from PROJECT-CONTEXT.md:
tests first, then implementation, then npm run test:coverage, lint,
and build.
```

**I want to write it variant:**
```
I want to work on [feature name], and I want to write this one myself.

Help me think it through, but don't write the code:
1. What should I test first? Describe the test in pseudocode.
2. What's the implementation strategy? Explain the algorithm.
3. Where should the files go? (Check FILE-ORGANIZATION.md)

Let's start with the test design.
```

---

## Oracle Mismatch

**When:** A test disagrees with `docs/examples/eng-pathway.md` or `samples/tiny.expected.json`

```
The test for [thing] doesn't match the oracle.
Expected [value] from [oracle file], got [value].

Don't change the test or the oracle yet. Help me figure out which
one is wrong:
1. Re-derive the expected value by hand from the rules in PLAN.md.
2. Does the oracle match that? Does the code?
3. If the oracle is wrong, which other numbers in it depend on
   this one?
```

---

## Bug Fix

**When:** Asking AI to help fix a bug

```
I'm seeing a bug: [bug description].

Help me work through it:
1. What test would reproduce this bug?
2. Where do you think the problem is?
3. What's the fix?

After we fix it, we'll run npm run test:coverage, npm run lint, and
npm run build and make sure everything still passes.
```

**I want to write it variant:**
```
I'm seeing a bug: [bug description].

Help me track it down. I'll write the fix myself, but I need your help
understanding the problem.

1. What test would reproduce this?
2. Walk me through what's happening and why.
3. What approach should I take to fix it?
```

---

## Create Documentation

**When:** Asking AI to create or update docs

```
I need documentation for [topic].

Create it at docs/[NAME].md using SCREAMING-CASE naming.
(A hand-worked example goes in docs/examples/[name].md instead.)
Reference any existing docs that are relevant, especially PLAN.md.

Per FILE-ORGANIZATION.md: all docs go in docs/, not root.
```

---

## Create AI Context File

**When:** Asking AI to create AI workflow documentation

```
I need an AI context file for [topic].

Create it at .claude/[NAME].md using SCREAMING-CASE naming.
Cross-reference PROJECT-CONTEXT.md where relevant.

Per FILE-ORGANIZATION.md: all AI context goes in .claude/.
```

---

## Create Source Code

**When:** Asking AI to help create new code files

```
I need to create [module/function] for [purpose].

Let's figure out the right approach:
- Does PLAN.md already name this file? If so, use that path.
- Otherwise, where should it go? (Check FILE-ORGANIZATION.md)
- What tests do we need? They go next to the file as [name].test.ts.
- Tests first, then implementation.
- Raw input only enters through src/io/validateInput.ts (the per-tab
  checks live in src/io/validateCatalog.ts and validateTerm.ts).
```

**I want to write it variant:**
```
I need to create [module/function] for [purpose].

Help me plan it out -- I'll do the writing. Where should the file go,
what should the tests look like (in pseudocode), and what's the
implementation strategy?
```

---

## Correction Prompts

### AI Forgot Tests

**When:** AI writes or suggests code without tests

```
Hold on -- we skipped tests. Per PROJECT-CONTEXT.md, we need tests
before code. What tests should we write for this? At minimum:
- Unit test for each pure function
- Oracle test if samples/ or docs/examples/ covers it
- Invariant test if there's a rule that must always hold
```

### AI Created File in Wrong Location

**When:** AI creates file in root or wrong directory

```
That file ended up in the wrong place. Per FILE-ORGANIZATION.md:
- Docs go in docs/ (worked examples in docs/examples/)
- Datasets go in samples/
- AI context goes in .claude/
- Source goes in src/, in the folder PLAN.md gives it
- Tests sit next to the file they test as [name].test.ts

Can you move it?
```

### AI Skipped Input Validation

**When:** AI lets raw spreadsheet or JSON data reach the solver

```
That's using raw input without validation. Per PROJECT-CONTEXT.md,
all input goes through src/io/validateInput.ts first, with
plain-language errors that name the tab and row. Everything after
that works on the typed Problem. Can we route it through there?
```

### AI Used Unsafe Types

**When:** AI uses `any` or other untyped patterns

```
That's using unsafe/untyped data without a good reason. Can we tighten
it up? If it's input data, it belongs in the validation code in src/io/
(validateCatalog.ts or validateTerm.ts, reached through validateInput.ts).
If the structure is unknown, validate and narrow the type first.
```

### AI Put Browser Code in the Solver Core

**When:** React, `window`, or `document` shows up outside `src/ui/` or `src/worker/`

```
The solver core has to run in Node under Vitest, so it can't import
React or touch the DOM. Can we move that part into src/ui/ or
src/worker/ and have the core return plain data instead?
```

### AI Followed the Sample Project

**When:** AI suggests Jest, ESLint, Zod, `src/core/`, `__tests__/`, or anything else from `.claude/Sample TS Project/`

```
That convention comes from the sample project in .claude/Sample TS Project/,
which is reference material only. This project uses Vitest, oxlint,
camelCase files, and colocated tests. Please check PROJECT-CONTEXT.md
and FILE-ORGANIZATION.md and redo that the way this project does it.
```

### AI Weakened the Coverage Bar

**When:** AI lowers a threshold, adds a coverage exclusion, or skips a test to get a green run

```
Please undo that. Per PROJECT-CONTEXT.md, we never lower the coverage
thresholds or exclude code to make a run pass. What test is missing?
Let's write that instead.
```

### AI Wrote Code I Don't Understand

**When:** AI hands over code you couldn't confidently change yourself

```
Hold on -- I don't follow that code yet. Walk me through it piece by
piece: what each part does, why you built it that way, and what I'd
change if [scenario]. Don't move on until I can explain it back.
```

### AI Tone Went Robotic

**When:** AI responses become terse, overly formal, or list-heavy

```
Your tone shifted -- you're sounding pretty robotic. Remember, we're
pair-programming here. Keep things conversational. Explain your
thinking like you're talking to a colleague, not writing a report.
```

---

## Session End

**When:** Wrapping up a development session

```
Let's wrap up. Can you run through the exit checklist?

1. Run npm run test:coverage -- all passing, coverage at or above 80%?
2. Run npm run lint -- clean?
3. Run npm run build -- no type errors?
4. Check the root directory -- only the files listed in
   FILE-ORGANIZATION.md Rule 1? Anything else sneak in?
5. What did we accomplish this session?
6. Update ROADMAP.md checkboxes and the "Current Project State"
   section of PROJECT-CONTEXT.md
7. Create a session summary in .claude/session-summaries/. Include
   which code you wrote, which I wrote, and anything I should have
   you walk me through again.

If everything looks good, I'll commit.
```

---

## Status Check

**When:** You want a quick project status

```
Quick status check:
1. Run npm run test:coverage
2. What milestone are we in? How many tests, what's coverage?
3. What's the next unchecked item on the ROADMAP?
```

---

## Verify File Organization

**When:** Checking if files are in correct locations

```
Can you do a file organization audit?

Check .claude/FILE-ORGANIZATION.md, then:
- Is anything in root that isn't on the Rule 1 list?
- Are all tests next to the file they test (no __tests__/ folders)?
- Are all docs in docs/ and all datasets in samples/?
- Any React or DOM imports outside src/ui/ and src/worker/?
- Anything look out of place?
```

---

## Find Untested Code

**When:** Coverage drops below 80%, or you suspect something isn't tested

```
Help me find code that isn't tested.

Run npm run test:coverage and go through the report: which files and
line numbers are uncovered, and which branches never ran? Don't touch
the thresholds or exclusions. Then let's prioritize:
- Pure functions get unit tests
- Anything covered by samples/ or docs/examples/ gets an oracle test
- Rules that must always hold get invariant tests
```

---

## Refactor Code

**When:** Asking AI to help refactor existing code

```
I want to refactor [code] because [reason].

Before we touch anything:
1. Run npm test to get our baseline
2. Then we'll make changes
3. Then run npm run test:coverage -- everything should still pass,
   and coverage should not drop
4. Lint and build should stay clean

Tests are our safety net here. If tests pass before and after,
the refactor is good.
```

---

## Pre-Commit Check

**When:** Before committing changes

```
Pre-commit check. Run these and tell me if we're good:
1. npm run test:coverage
2. npm run lint
3. npm run build
4. ls on root -- only the files listed in FILE-ORGANIZATION.md Rule 1?
5. Did the ROADMAP.md checkboxes get updated for anything we finished?

Green across the board? I'll commit.
```

---

## Read Roadmap

**When:** You want to know what to build next

```
Can you read ROADMAP.md and tell me where we stand?
- What milestone are we in?
- What's the next unchecked item?
- What does PLAN.md say about it?
- What tests will we need, and is there an oracle for them?

Then let's talk through the approach.
```

---
