import { useState } from "react";
import { buildProblem } from "../io/buildProblem.ts";
import { validateInput, type ValidationResult } from "../io/validateInput.ts";
import type { Problem } from "../model/types.ts";
import type { KeptOption } from "../solver/solveMany.ts";
import type { BatchRequest } from "../worker/runBatch.ts";
import { workerSolver, type SolverClient } from "../worker/solverClient.ts";
import { LoadStep } from "./LoadStep.tsx";
import { progressText, stoppedResults, type Results } from "./results.ts";
import { ResultsStep } from "./ResultsStep.tsx";
import { ReviewStep } from "./ReviewStep.tsx";

/** What was loaded, and what validation made of it. */
interface Loaded {
  name: string;
  validation: ValidationResult;
}

/**
 * Where the last Solve is. The problem is the one solved (the loaded
 * input with the admin's priorities), built here too, to rank the options
 * kept if the admin stops.
 */
type Batch =
  | { status: "running"; problem: Problem; count: number; stop: () => void }
  | { status: "finished"; problem: Problem; results: Results }
  | { status: "failed"; message: string };

/**
 * The 3-step wizard (PLAN.md, User interface): Load -> Review -> Results.
 * This component only remembers where the admin is; each step is its own
 * component. Results appear under Review, so the admin can change a
 * priority and solve again without going back. Nothing is uploaded or
 * stored anywhere: the input lives in this tab's memory only.
 *
 * `solver` runs each batch; the real one is a Web Worker, so the page
 * stays responsive. Tests pass a fake.
 */
export default function App({ solver = workerSolver }: { solver?: SolverClient }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [batch, setBatch] = useState<Batch | null>(null);
  // The options the running batch has finished so far, in the order it finished them.
  const [kept, setKept] = useState<KeptOption[]>([]);

  function solve(request: BatchRequest) {
    const problem = buildProblem(request.input);
    setKept([]);
    const stop = solver.start(request, (message) => {
      // The client sends nothing after a stop, so every message is for this batch.
      if (message.type === "option") setKept((earlier) => [...earlier, message.option]);
      else if (message.type === "done") setBatch({ status: "finished", problem, results: message.result });
      else setBatch({ status: "failed", message: message.message });
    });
    setBatch({ status: "running", problem, count: request.count, stop });
  }

  function stopBatch(running: Extract<Batch, { status: "running" }>) {
    running.stop();
    setBatch({ status: "finished", problem: running.problem, results: stoppedResults(kept, running.count, running.problem) });
  }

  function loadAnother() {
    if (batch?.status === "running") batch.stop();
    setLoaded(null);
    setBatch(null);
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
          <ReviewStep
            name={loaded.name}
            validation={loaded.validation}
            solving={batch?.status === "running"}
            onSolve={solve}
            onBack={loadAnother}
          />
          {batch?.status === "running" && (
            <section>
              <h2>Step 3: Results</h2>
              <p>
                {progressText(kept.length, batch.count)}{" "}
                <button type="button" onClick={() => stopBatch(batch)}>
                  Stop
                </button>
              </p>
            </section>
          )}
          {/* Mounted afresh after every run (the running view replaces it), so it starts at option 1, unfiltered. */}
          {batch?.status === "finished" && <ResultsStep problem={batch.problem} result={batch.results} />}
          {batch?.status === "failed" && (
            <section>
              <h2>Step 3: Results</h2>
              <p role="alert">The solver stopped with an error: {batch.message}</p>
            </section>
          )}
        </>
      )}
    </main>
  );
}
