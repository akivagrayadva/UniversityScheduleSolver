import { useState } from "react";
import { formatMessage } from "../io/tabs.ts";
import { validateInput, type ValidationResult } from "../io/validateInput.ts";
import { LoadStep } from "./LoadStep.tsx";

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
        // Step 2 (Review) grows from here (M5 step 4).
        <section>
          <h2>Loaded: {loaded.name}</h2>
          {loaded.validation.errors.length === 0 ? (
            <p>No problems found.</p>
          ) : (
            <ul>
              {loaded.validation.errors.map((message, i) => (
                <li key={i}>{formatMessage(message)}</li>
              ))}
            </ul>
          )}
          <button type="button" onClick={() => setLoaded(null)}>
            Load a different file
          </button>
        </section>
      )}
    </main>
  );
}
