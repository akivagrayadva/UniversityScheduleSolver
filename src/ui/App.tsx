import { useState } from "react";
import { validateInput, type ValidationResult } from "../io/validateInput.ts";
import type { BatchRequest } from "../worker/runBatch.ts";
import { LoadStep } from "./LoadStep.tsx";
import { ReviewStep } from "./ReviewStep.tsx";

/** What was loaded, and what validation made of it. */
interface Loaded {
  name: string;
  validation: ValidationResult;
}

/**
 * The 3-step wizard (PLAN.md, User interface): Load -> Review -> Results.
 * This component only remembers where the admin is; each step is its own
 * component. Nothing is uploaded or stored anywhere: the input lives in
 * this tab's memory only.
 */
export default function App() {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [request, setRequest] = useState<BatchRequest | null>(null);

  function step() {
    if (loaded === null) {
      return <LoadStep onLoad={(name, raw) => setLoaded({ name, validation: validateInput(raw) })} />;
    }
    if (request === null) {
      return (
        <ReviewStep name={loaded.name} validation={loaded.validation} onSolve={setRequest} onBack={() => setLoaded(null)} />
      );
    }
    // Stand-in until the solver is connected (M5 steps 5 and 6).
    return (
      <section>
        <h2>Step 3: Results</h2>
        <p>
          Asked for {request.count} options from seed {request.seed}. The solver is connected in a later step.
        </p>
      </section>
    );
  }

  return (
    <main>
      <h1>Course Correction</h1>
      <p>
        Build a weekly course schedule from a spreadsheet. Your data stays in
        this browser tab -- nothing is uploaded or stored.
      </p>
      {step()}
    </main>
  );
}
