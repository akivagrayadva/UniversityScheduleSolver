import { useMemo, useState } from "react";
import type { Day, Problem, Schedule, SectionId, Violation } from "../model/types.ts";
import { formatClock } from "../model/weeklyTime.ts";
import { whyHere } from "../trace/whyHere.ts";
import { formatNumber } from "../util/format.ts";
import { mustGet } from "../util/maps.ts";
import {
  NO_FILTER,
  offeredCourses,
  scoreSchedule,
  SUMMARY_COLUMNS,
  summaryRows,
  timetable,
  type GridFilter,
  type Placement,
  type Results,
  type ShownSchedule,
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
  /** The department's own timetable for this term (EWU samples), to compare the options with. */
  published?: Schedule;
}

/**
 * Step 3 of the wizard (PLAN.md, User interface): the options summary,
 * then one option at a time as a timetable (with filters), "why here?"
 * for a clicked section, and its violations. With a published timetable,
 * it gets a summary row of its own, can be shown like an option, and each
 * option's timetable marks the sections it places differently. Remembers
 * what is shown, the filters, and the clicked section.
 */
export function ResultsStep({ problem, result, published }: ResultsStepProps) {
  // Scored once, not on every redraw: pruning a real term takes a moment.
  const scored = useMemo(() => published && scoreSchedule(published, problem), [published, problem]);
  // Index into the summary's rows (the published row first, if any); starts at option 1.
  const [shown, setShown] = useState(published ? 1 : 0);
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

  const rows = summaryRows(result, problem, scored);
  const schedules: ShownSchedule[] = scored ? [scored, ...result.options] : result.options;
  const row = rows[shown];
  const option = schedules[shown];
  // Changes are marked on an option's timetable, never on the published one itself.
  const compareTo = row.rank === null ? undefined : published;
  return (
    <section>
      <h2>Step 3: Results</h2>
      {result.shortfall && <p>{result.shortfall}</p>}
      <SummaryTable rows={rows} withPublished={scored !== undefined} onShow={setShown} />

      <h3>{row.rank === null ? "Published timetable" : `Option ${row.rank}`}</h3>
      <Filters problem={problem} filter={filter} onChange={setFilter} />
      {row.differsFromPublished !== null && (
        <p>
          * = a different time or instructor from the published timetable: {row.differsFromPublished} of{" "}
          {problem.input.sections.length} sections.
        </p>
      )}
      <Timetable option={option} problem={problem} filter={filter} compareTo={compareTo} onPick={setPicked} />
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

interface SummaryTableProps {
  rows: SummaryRow[];
  /** Show the "Differs from published" column. */
  withPublished: boolean;
  onShow: (index: number) => void;
}

function SummaryTable({ rows, withPublished, onShow }: SummaryTableProps) {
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
          {withPublished && <th>Differs from published</th>}
          <th></th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={row.rank ?? "published"}>
            <td>{row.rank ?? "Published"}</td>
            <td>{row.hardViolations}</td>
            {SUMMARY_COLUMNS.map(({ id }) => {
              const cost = row.softCosts[id];
              return <td key={id}>{cost === null ? "off" : formatNumber(cost)}</td>;
            })}
            <td>{formatNumber(row.weightedSoft)}</td>
            <td>{differs(row.differsFromFirst)}</td>
            {withPublished && <td>{differs(row.differsFromPublished)}</td>}
            <td>
              <button type="button" onClick={() => onShow(i)}>
                {row.rank === null ? "Show published" : `Show option ${row.rank}`}
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** "3 sections", "1 section", or "-" for a row compared with itself. */
const differs = (n: number | null) => (n === null ? "-" : `${n} section${n === 1 ? "" : "s"}`);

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
  option: ShownSchedule;
  problem: Problem;
  filter: GridFilter;
  /** The published timetable, to mark changed placements with "* ". */
  compareTo?: Schedule;
  onPick: (section: SectionId) => void;
}

/** Days across, start times down; every placement is a button that asks "why here?". */
function Timetable({ option, problem, filter, compareTo, onPick }: TimetableProps) {
  const grid = timetable(option.schedule, problem, filter, compareTo);
  const describe = ({ section, value, changed }: Placement) =>
    `${changed ? "* " : ""}${section}, ${value.room}, ${value.instructor}, to ${formatClock(mustGet(problem.slotById, value.slot).end)}`;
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
