import { useState } from "react";
import { buildProblem } from "../io/buildProblem.ts";
import { validateInput, type ValidationResult } from "../io/validateInput.ts";
import type { Problem, Schedule } from "../model/types.ts";
import type { KeptOption } from "../solver/solveMany.ts";
import type { BatchRequest } from "../worker/runBatch.ts";
import { workerSolver, type SolverClient } from "../worker/solverClient.ts";
import { BUNDLED_SAMPLES, sampleInput, type LoadedInput } from "./inputSources.ts";
import { LoadStep } from "./LoadStep.tsx";
import { progressText, stoppedResults, type Results } from "./results.ts";
import { ResultsStep } from "./ResultsStep.tsx";
import { ReviewStep } from "./ReviewStep.tsx";

type Step = 1 | 2 | 3;
const STEP_NAMES: Record<Step, string> = { 1: "Load", 2: "Review", 3: "Results" };

/** What was loaded, and what validation made of it. */
interface Loaded {
  name: string;
  validation: ValidationResult;
  /** The department's published timetable, for the EWU samples. */
  published?: Schedule;
  /** Counts loads, so each new file gets a fresh Review (see the key below). */
  id: number;
}

/**
 * Where the last Solve is. The problem is the one solved (the loaded
 * input with the admin's priorities), built here too, to rank the options
 * kept if the admin stops.
 */
type Batch =
  | { status: "running"; problem: Problem; count: number; published?: Schedule; stop: () => void }
  | { status: "finished"; problem: Problem; results: Results; published?: Schedule }
  | { status: "failed"; message: string };

/**
 * The 3-step wizard (PLAN.md, User interface): Load -> Review -> Results,
 * one pane at a time under a Previous/Next bar. Loading moves on to
 * Review, and Solve to Results; Next on Load loads the sample shown.
 * Every pane stays in the page, only hidden, so going back and forth
 * between Review and Results keeps the priorities, the filters and the
 * option shown. Nothing is uploaded or stored anywhere: the input
 * lives in this tab's memory only.
 *
 * `solver` runs each batch; the real one is a Web Worker, so the page
 * stays responsive. Tests pass a fake.
 */
export default function App({ solver = workerSolver }: { solver?: SolverClient }) {
  const [step, setStep] = useState<Step>(1);
  // The sample shown on Load, kept here so Next can load it too (see goOn).
  const [sampleIndex, setSampleIndex] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [batch, setBatch] = useState<Batch | null>(null);
  // The options the running batch has finished so far, in the order it finished them.
  const [kept, setKept] = useState<KeptOption[]>([]);

  /** A new file replaces everything: a running batch stops, old results go. */
  function load({ name, raw, published }: LoadedInput) {
    if (batch?.status === "running") batch.stop();
    setBatch(null);
    setLoaded({ name, validation: validateInput(raw), published, id: (loaded?.id ?? 0) + 1 });
    setStep(2);
  }

  function solve(request: BatchRequest, published: Schedule | undefined) {
    const problem = buildProblem(request.input);
    setKept([]);
    const stop = solver.start(request, (message) => {
      // The client sends nothing after a stop, so every message is for this batch.
      if (message.type === "option") setKept((earlier) => [...earlier, message.option]);
      else if (message.type === "done") setBatch({ status: "finished", problem, results: message.result, published });
      else setBatch({ status: "failed", message: message.message });
    });
    setBatch({ status: "running", problem, count: request.count, published, stop });
    setStep(3);
  }

  function stopBatch(running: Extract<Batch, { status: "running" }>) {
    running.stop();
    const results = stoppedResults(kept, running.count, running.problem);
    setBatch({ status: "finished", problem: running.problem, results, published: running.published });
  }

  // Next goes only to a step with something to show. On Load it is the
  // same as Load sample, so flipping between samples is back, pick, Next.
  const canGoOn = step === 1 || (step === 2 && batch !== null);

  function goOn() {
    if (step === 1) load(sampleInput(BUNDLED_SAMPLES[sampleIndex]));
    else setStep((step + 1) as Step);
  }

  return (
    <main>
      <h1>Course Correction</h1>
      <p>
        Build a weekly course schedule from a spreadsheet. Your data stays in
        this browser tab -- nothing is uploaded or stored.
      </p>
      <nav aria-label="Steps" className="step-nav">
        <button type="button" disabled={step === 1} onClick={() => setStep((step - 1) as Step)}>
          Previous
        </button>{" "}
        <strong>
          Step {step} of 3: {STEP_NAMES[step]}
        </strong>{" "}
        <button type="button" disabled={!canGoOn} onClick={goOn}>
          Next
        </button>
      </nav>

      <div hidden={step !== 1}>
        <LoadStep sampleIndex={sampleIndex} onSampleChange={setSampleIndex} onLoad={load} />
      </div>

      <div hidden={step !== 2}>
        {loaded && (
          // A new key per load: React starts Review afresh, from the new file's priorities.
          <ReviewStep
            key={loaded.id}
            name={loaded.name}
            validation={loaded.validation}
            solving={batch?.status === "running"}
            onSolve={(request) => solve(request, loaded.published)}
          />
        )}
      </div>

      <div hidden={step !== 3}>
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
        {batch?.status === "finished" && (
          <ResultsStep problem={batch.problem} result={batch.results} published={batch.published} />
        )}
        {batch?.status === "failed" && (
          <section>
            <h2>Step 3: Results</h2>
            <p role="alert">The solver stopped with an error: {batch.message}</p>
          </section>
        )}
      </div>
    </main>
  );
}
