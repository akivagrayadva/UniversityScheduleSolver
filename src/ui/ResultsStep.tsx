import { useState } from "react";
import type { Day, Problem, SectionId, Violation } from "../model/types.ts";
import { formatClock } from "../model/weeklyTime.ts";
import { whyHere } from "../trace/whyHere.ts";
import { formatNumber } from "../util/format.ts";
import { mustGet } from "../util/maps.ts";
import {
  NO_FILTER,
  offeredCourses,
  SUMMARY_COLUMNS,
  summaryRows,
  timetable,
  type GridFilter,
  type Placement,
  type Results,
  type SummaryRow,
} from "./results.ts";

const DAY_NAMES: Record<Day, string> = {
  M: "Monday",
  T: "Tuesday",
  W: "Wednesday",
  R: "Thursday",
  F: "Friday",
  S: "Saturday",
  U: "Sunday",
};

interface ResultsStepProps {
  /** The problem that was solved: the loaded input with the admin's priorities. */
  problem: Problem;
  result: Results;
}

/**
 * Step 3 of the wizard (PLAN.md, User interface): the options summary,
 * then one option at a time as a timetable (with filters), "why here?"
 * for a clicked section, and its violations. Remembers which option is
 * shown, the filters, and the clicked section.
 */
export function ResultsStep({ problem, result }: ResultsStepProps) {
  const [shown, setShown] = useState(0); // index into result.options
  const [filter, setFilter] = useState<GridFilter>(NO_FILTER);
  const [picked, setPicked] = useState<SectionId | null>(null);

  // No options only when Stop came before the first was finished: the message is all there is.
  if (result.options.length === 0) {
    return (
      <section>
        <h2>Step 3: Results</h2>
        <p>{result.shortfall}</p>
      </section>
    );
  }

  const option = result.options[shown];
  return (
    <section>
      <h2>Step 3: Results</h2>
      {result.shortfall && <p>{result.shortfall}</p>}
      <SummaryTable rows={summaryRows(result, problem)} onShow={setShown} />

      <h3>Option {shown + 1}</h3>
      <Filters problem={problem} filter={filter} onChange={setFilter} />
      <Timetable option={option} problem={problem} filter={filter} onPick={setPicked} />
      {picked && (
        <>
          <h3>Why here? {picked}</h3>
          {whyHere(picked, option, problem).map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </>
      )}
      <Violations violations={option.violations} />
    </section>
  );
}

function SummaryTable({ rows, onShow }: { rows: SummaryRow[]; onShow: (index: number) => void }) {
  return (
    <table>
      <thead>
        <tr>
          <th>Option</th>
          <th>Hard violations</th>
          {SUMMARY_COLUMNS.map(({ id, label }) => (
            <th key={id}>{label}</th>
          ))}
          <th>Weighted soft total</th>
          <th>Differs from #1</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={row.rank}>
            <td>{row.rank}</td>
            <td>{row.hardViolations}</td>
            {SUMMARY_COLUMNS.map(({ id }) => {
              const cost = row.softCosts[id];
              return <td key={id}>{cost === null ? "off" : formatNumber(cost)}</td>;
            })}
            <td>{formatNumber(row.weightedSoft)}</td>
            <td>{row.differsFromFirst === null ? "-" : sections(row.differsFromFirst)}</td>
            <td>
              <button type="button" onClick={() => onShow(i)}>
                Show option {row.rank}
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const sections = (n: number) => `${n} section${n === 1 ? "" : "s"}`;

interface FiltersProps {
  problem: Problem;
  filter: GridFilter;
  onChange: (filter: GridFilter) => void;
}

/** Room, instructor and course menus; "All" is the empty value. */
function Filters({ problem, filter, onChange }: FiltersProps) {
  return (
    <p>
      <label>
        Room{" "}
        <select value={filter.room} onChange={(event) => onChange({ ...filter, room: event.target.value })}>
          <option value="">All</option>
          {problem.input.rooms.map((room) => (
            <option key={room.id}>{room.id}</option>
          ))}
        </select>
      </label>{" "}
      <label>
        Instructor{" "}
        <select value={filter.instructor} onChange={(event) => onChange({ ...filter, instructor: event.target.value })}>
          <option value="">All</option>
          {problem.input.instructors.map((instructor) => (
            <option key={instructor.id} value={instructor.id}>
              {instructor.name} ({instructor.id})
            </option>
          ))}
        </select>
      </label>{" "}
      <label>
        Course{" "}
        <select value={filter.course} onChange={(event) => onChange({ ...filter, course: event.target.value })}>
          <option value="">All</option>
          {offeredCourses(problem).map((course) => (
            <option key={course}>{course}</option>
          ))}
        </select>
      </label>
    </p>
  );
}

interface TimetableProps {
  option: Results["options"][number];
  problem: Problem;
  filter: GridFilter;
  onPick: (section: SectionId) => void;
}

/** Days across, start times down; every placement is a button that asks "why here?". */
function Timetable({ option, problem, filter, onPick }: TimetableProps) {
  const grid = timetable(option.schedule, problem, filter);
  const describe = ({ section, value }: Placement) =>
    `${section}, ${value.room}, ${value.instructor}, to ${formatClock(mustGet(problem.slotById, value.slot).end)}`;
  return (
    <>
      <table aria-label="Timetable">
        <thead>
          <tr>
            <th>Start</th>
            {grid.days.map((day) => (
              <th key={day}>{DAY_NAMES[day]}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grid.rows.map((row) => (
            <tr key={row.start}>
              <th scope="row">{formatClock(row.start)}</th>
              {row.cells.map((cell, i) => (
                <td key={grid.days[i]}>
                  {cell.map((placement) => (
                    <div key={placement.section}>
                      <button type="button" onClick={() => onPick(placement.section)}>
                        {describe(placement)}
                      </button>
                    </div>
                  ))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {grid.unscheduled.length > 0 && (
        <p>
          Not placed:{" "}
          {grid.unscheduled.map((section) => (
            <button key={section} type="button" onClick={() => onPick(section)}>
              {section}
            </button>
          ))}
        </p>
      )}
    </>
  );
}

/** Hard violations in full (each needs the admin's review); soft ones collapsed. */
function Violations({ violations }: { violations: Violation[] }) {
  const hard = violations.filter((violation) => violation.kind === "hard");
  const soft = violations.filter((violation) => violation.kind === "soft");
  const list = (shown: Violation[]) => (
    <ul>
      {shown.map((violation, i) => (
        <li key={i}>
          {violation.message} ({violation.constraint})
        </li>
      ))}
    </ul>
  );
  return (
    <>
      <h3>Violations</h3>
      {hard.length === 0 ? (
        <p>No hard rules broken.</p>
      ) : (
        <>
          <p>Hard rules broken (needs admin review):</p>
          {list(hard)}
        </>
      )}
      <details>
        <summary>Soft rules broken ({soft.length})</summary>
        {list(soft)}
      </details>
    </>
  );
}
