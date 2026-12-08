import { useMemo, useState, type FormEvent } from "react";
import { formatMessage, type InputMessage } from "../io/tabs.ts";
import type { ValidationResult } from "../io/validateInput.ts";
import { PRIORITIES } from "../io/validateTerm.ts";
import type { Priority, ValidInput } from "../model/types.ts";
import type { BatchRequest } from "../worker/runBatch.ts";
import {
  batchRequest,
  OPTION_COUNT,
  PAIR_CLASS_LABELS,
  PRIORITY_ROWS,
  readWholeNumber,
  reviewPairs,
  SEED,
} from "./review.ts";

interface ReviewStepProps {
  /** What was loaded, as the Load step named it. */
  name: string;
  validation: ValidationResult;
  /** A batch is running: Solve is off until it is done or stopped. */
  solving: boolean;
  /** Called when the admin clicks Solve with everything filled in correctly. */
  onSolve: (request: BatchRequest) => void;
  onBack: () => void;
}

/**
 * Step 2 of the wizard (PLAN.md, User interface): what validation found,
 * the derived course pairs, and the admin's choices for the solve. Errors
 * block solving: with any error there is no input to solve, so no Solve
 * button.
 */
export function ReviewStep({ name, validation, solving, onSolve, onBack }: ReviewStepProps) {
  const { errors, notes, input } = validation;
  return (
    <section>
      <h2>Step 2: Review</h2>
      <p>
        Loaded: {name}{" "}
        <button type="button" onClick={onBack}>
          Load a different file
        </button>
      </p>
      {errors.length === 0 ? (
        <p>No problems found.</p>
      ) : (
        <>
          <p>Fix these in your file and load it again; the solver can't run until they are gone:</p>
          <MessageList messages={errors} />
        </>
      )}
      {notes.length > 0 && (
        <>
          <p>Notes (nothing to fix):</p>
          <MessageList messages={notes} />
        </>
      )}
      {input && <SolveForm input={input} solving={solving} onSolve={onSolve} />}
      {input && <PairsTable input={input} />}
    </section>
  );
}

function MessageList({ messages }: { messages: InputMessage[] }) {
  return (
    <ul>
      {messages.map((message, i) => (
        <li key={i}>{formatMessage(message)}</li>
      ))}
    </ul>
  );
}

/** The priority menus, number of options and seed, and the Solve button. */
interface SolveFormProps {
  input: ValidInput;
  solving: boolean;
  onSolve: (request: BatchRequest) => void;
}

function SolveForm({ input, solving, onSolve }: SolveFormProps) {
  // Starts from the file's priorities; changes here never touch the file.
  const [settings, setSettings] = useState(input.settings);
  // The boxes' text as typed; read as numbers only on Solve.
  const [countText, setCountText] = useState(String(OPTION_COUNT.initial));
  const [seedText, setSeedText] = useState(String(SEED.initial));
  const [formError, setFormError] = useState<string | null>(null);

  function solve(event: FormEvent) {
    event.preventDefault(); // a form's submit would otherwise reload the page
    const count = readWholeNumber(countText, OPTION_COUNT.min, OPTION_COUNT.max);
    const seed = readWholeNumber(seedText, SEED.min, SEED.max);
    if (count === null) {
      setFormError(`Number of options must be a whole number from ${OPTION_COUNT.min} to ${OPTION_COUNT.max}.`);
    } else if (seed === null) {
      setFormError(`Seed must be a whole number from ${SEED.min} to ${SEED.max}.`);
    } else {
      setFormError(null);
      onSolve(batchRequest(input, settings, count, seed));
    }
  }

  return (
    <form onSubmit={solve}>
      <h3>Priorities</h3>
      {PRIORITY_ROWS.map(({ id, label }) => (
        <p key={id}>
          <label>
            {label}{" "}
            <select
              value={settings[id]}
              onChange={(event) => setSettings({ ...settings, [id]: event.target.value as Priority })}
            >
              {PRIORITIES.map((priority) => (
                <option key={priority}>{priority}</option>
              ))}
            </select>
          </label>{" "}
          ({id})
        </p>
      ))}
      <h3>Solve</h3>
      <p>
        <label>
          Number of options{" "}
          <input type="number" value={countText} onChange={(event) => setCountText(event.target.value)} />
        </label>{" "}
        <label>
          Seed <input type="number" value={seedText} onChange={(event) => setSeedText(event.target.value)} />
        </label>{" "}
        (the same file, priorities and seed always give the same options)
      </p>
      {formError && <p role="alert">{formError}</p>}
      <button type="submit" disabled={solving}>
        Solve
      </button>
    </form>
  );
}

/** Every pair of this term's courses, collapsed: a real term has hundreds. */
function PairsTable({ input }: { input: ValidInput }) {
  // Worked out once per input, not on every redraw (menu changes redraw the step).
  const pairs = useMemo(() => reviewPairs(input), [input]);
  return (
    <details>
      <summary>Course pairs this term ({pairs.length})</summary>
      <p>
        Courses a student could take in the same term should not meet at the same time. The cost is the
        pair's weight: what the two courses meeting at the same time counts, before the take-together
        priority is applied.
      </p>
      <table>
        <thead>
          <tr>
            <th>Courses</th>
            <th>Relationship</th>
            <th>Cost if they overlap</th>
            <th>Why</th>
          </tr>
        </thead>
        <tbody>
          {pairs.map((pair) => (
            <tr key={`${pair.a}|${pair.b}`}>
              <td>
                {pair.a} &amp; {pair.b}
              </td>
              <td>{PAIR_CLASS_LABELS[pair.class]}</td>
              <td>{pair.weight > 0 ? pair.weight : "none: may share a time"}</td>
              <td>{pair.reason}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
