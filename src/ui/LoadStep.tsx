import { useState } from "react";
import { BUNDLED_SAMPLES, parseInputFile, sampleInput, TEMPLATE_FILE_NAME, templateHref, type LoadedInput } from "./inputSources.ts";

interface LoadStepProps {
  /**
   * The sample shown in the list, by its position in BUNDLED_SAMPLES. The
   * page keeps it, so its Next button can load the sample shown too.
   */
  sampleIndex: number;
  onSampleChange: (sampleIndex: number) => void;
  /** Called with a name to show (the sample's label or the file's name), the raw input, and a sample's published timetable. */
  onLoad: (loaded: LoadedInput) => void;
}

/**
 * Step 1 of the wizard (PLAN.md, User interface): pick a bundled sample or
 * upload a JSON file, or download the template. It only reads input;
 * checking it is the Review step's job.
 */
export function LoadStep({ sampleIndex, onSampleChange, onLoad }: LoadStepProps) {
  // Why the last uploaded file could not be read, if it couldn't.
  const [fileError, setFileError] = useState<string | null>(null);

  async function readFile(file: File) {
    const parsed = parseInputFile(file.name, await file.text());
    if ("error" in parsed) {
      setFileError(parsed.error);
    } else {
      setFileError(null);
      onLoad({ name: file.name, raw: parsed.raw });
    }
  }

  return (
    <section>
      <h2>Step 1: Load</h2>
      <p>
        <label>
          Sample data{" "}
          <select value={BUNDLED_SAMPLES[sampleIndex].id} onChange={(event) => onSampleChange(event.target.selectedIndex)}>
            {BUNDLED_SAMPLES.map((sample) => (
              <option key={sample.id} value={sample.id}>
                {sample.label}
              </option>
            ))}
          </select>
        </label>{" "}
        <button type="button" onClick={() => onLoad(sampleInput(BUNDLED_SAMPLES[sampleIndex]))}>
          Load sample
        </button>
      </p>
      <p>
        <label>
          Your own file (.json){" "}
          <input
            type="file"
            accept=".json,application/json"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void readFile(file);
            }}
          />
        </label>
      </p>
      {fileError && <p role="alert">{fileError}</p>}
      <p>
        <a href={templateHref()} download={TEMPLATE_FILE_NAME}>
          Download a template
        </a>{" "}
        (the tiny example, filled in: replace its rows with your own)
      </p>
    </section>
  );
}
