import { useState } from "react";
import { buildProblem } from "../io/buildProblem.ts";
import { validateInput, type ValidationResult } from "../io/validateInput.ts";
import type { Problem } from "../model/types.ts";
import { solveMany, type SolveManyResult } from "../solver/solveMany.ts";
import type { BatchRequest } from "../worker/runBatch.ts";
import { LoadStep } from "./LoadStep.tsx";
import { ResultsStep } from "./ResultsStep.tsx";
import { ReviewStep } from "./ReviewStep.tsx";

/** What was loaded, and what validation made of it. */
interface Loaded {
  name: string;
  validation: ValidationResult;
}

/** The last solve: the problem as solved (with the admin's priorities) and its options. */
interface Solved {
  problem: Problem;
  result: SolveManyResult;
  /** Counts solves, so each new set of results starts fresh (see the key below). */
  run: number;
}

/**
 * The 3-step wizard (PLAN.md, User interface): Load -> Review -> Results.
 * This component only remembers where the admin is; each step is its own
 * component. Results appear under Review, so the admin can change a
 * priority and solve again without going back. Nothing is uploaded or
 * stored anywhere: the input lives in this tab's memory only.
 */
export default function App() {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [solved, setSolved] = useState<Solved | null>(null);

  // Stand-in until the worker is connected (M5 step 6): solves right here,
  // so the page freezes until it is done (seconds for a real term).
  function solve(request: BatchRequest) {
    const problem = buildProblem(request.input);
    const result = solveMany(problem, { count: request.count, seed: request.seed });
    setSolved({ problem, result, run: (solved?.run ?? 0) + 1 });
  }

  function loadAnother() {
    setLoaded(null);
    setSolved(null);
  }

  return (
    <main>
      <h1>Course Correction</h1>
      <p>
        Build a weekly course schedule from a spreadsheet. Your data stays in
        this browser tab -- nothing is uploaded or stored.
      </p>
      {loaded === null ? (
        <LoadStep onLoad={(name, raw) => setLoaded({ name, validation: validateInput(raw) })} />
      ) : (
        <>
          <ReviewStep name={loaded.name} validation={loaded.validation} onSolve={solve} onBack={loadAnother} />
          {/* A new key per solve: React then starts ResultsStep afresh (option 1, no filters). */}
          {solved && <ResultsStep key={solved.run} problem={solved.problem} result={solved.result} />}
        </>
      )}
    </main>
  );
}
