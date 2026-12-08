import { SOFT_CONSTRAINTS } from "../constraints/softConstraints.ts";
import { DAYS } from "../model/weeklyTime.ts";
import type {
  CourseId,
  Day,
  InstructorId,
  Minutes,
  Problem,
  RoomId,
  Schedule,
  SectionId,
  SoftConstraintId,
  Value,
} from "../model/types.ts";
import { rankOptions, type KeptOption, type SolveManyResult } from "../solver/solveMany.ts";
import { mustGet } from "../util/maps.ts";

/**
 * The Results step's logic (PLAN.md, User interface and Multiple
 * results), kept out of the component so it is tested in plain Node.
 */

/** What the Results step shows: the options, best first, and why there are fewer than asked for, if there are. */
export type Results = Pick<SolveManyResult, "options" | "shortfall">;

// ---- While solving ---------------------------------------------------------

/** The progress line while a batch runs. Stays on the last option until the batch is done. */
export function progressText(kept: number, count: number): string {
  return `Building option ${Math.min(kept + 1, count)} of ${count}...`;
}

/**
 * What Stop leaves (PLAN.md, Stopping early): the options finished so
 * far, ranked exactly as a finished batch ranks them, and a message
 * saying the batch was stopped and where.
 */
export function stoppedResults(kept: readonly KeptOption[], count: number, problem: Problem): Results {
  const shortfall =
    kept.length === 0
      ? `Stopped before the first of the ${count} options asked for was finished.`
      : `Stopped after ${kept.length} of the ${count} options asked for. These are the ones finished, best first.`;
  return { options: rankOptions(kept, problem), shortfall };
}

// ---- Summary table ---------------------------------------------------------

/** One summary column per soft rule, with a short heading, in the checker's order. */
const SHORT_NAMES: Record<SoftConstraintId, string> = {
  primeTime: "Prime time",
  blackoutAvoid: "Avoid windows",
  instructorPreference: "Instructor pref.",
  roomFit: "Room fit",
  sectionSpread: "Section spread",
  takeTogetherOverlap: "Take-together",
};

export const SUMMARY_COLUMNS: readonly { id: SoftConstraintId; label: string }[] = SOFT_CONSTRAINTS.map(({ id }) => ({
  id,
  label: SHORT_NAMES[id],
}));

/** One row of the options summary (PLAN.md, Multiple results: "What the admin sees"). */
export interface SummaryRow {
  /** 1 = best, as solveMany ranked them. */
  rank: number;
  /** How many hard violations the checker found, unscheduled sections included. */
  hardViolations: number;
  /** Each soft rule's raw cost (summed, before its priority), or null when the rule is Off. */
  softCosts: Record<SoftConstraintId, number | null>;
  /** The soft cost with priorities applied: the number options are ranked by. */
  weightedSoft: number;
  /** Sections with a different time or instructor from option 1; null for option 1 itself. */
  differsFromFirst: number | null;
}

/** The summary row of every option, best first. Off rules come from the problem's settings. */
export function summaryRows(result: Results, problem: Problem): SummaryRow[] {
  return result.options.map((option, i) => {
    let hardViolations = 0;
    const raw = new Map<string, number>(); // soft rule id -> its summed cost
    for (const violation of option.violations) {
      if (violation.kind === "hard") hardViolations++;
      else raw.set(violation.constraint, (raw.get(violation.constraint) ?? 0) + violation.cost);
    }
    const softCosts = {} as Record<SoftConstraintId, number | null>;
    for (const { id } of SUMMARY_COLUMNS) {
      softCosts[id] = problem.input.settings[id] === "Off" ? null : (raw.get(id) ?? 0);
    }
    return {
      rank: i + 1,
      hardViolations,
      softCosts,
      weightedSoft: option.cost.soft,
      differsFromFirst: i === 0 ? null : option.differsFromFirst,
    };
  });
}

// ---- Timetable -------------------------------------------------------------

/** What the timetable shows; "" means any. */
export interface GridFilter {
  room: RoomId | "";
  instructor: InstructorId | "";
  course: CourseId | "";
}

export const NO_FILTER: GridFilter = { room: "", instructor: "", course: "" };

/** One section where it was placed. */
export interface Placement {
  section: SectionId;
  value: Value;
}

/**
 * One option as a week (PLAN.md, User interface: days x time slots).
 * Rows are start times, not slots, so slots of different lengths that
 * start together share a row; each placement says when it ends.
 */
export interface Timetable {
  /** Monday to Friday, then Saturday and Sunday only if some slot meets then. */
  days: Day[];
  /** Every start time any slot has, earliest first; cells[i] is days[i]'s placements. */
  rows: { start: Minutes; cells: Placement[][] }[];
  /** Sections with no place in this option, in Sections tab order (not filtered). */
  unscheduled: SectionId[];
}

/** The timetable of one schedule, showing only the placements the filter picks. */
export function timetable(schedule: Schedule, problem: Problem, filter: GridFilter): Timetable {
  const { timeSlots, sections } = problem.input;
  const weekend: readonly Day[] = ["S", "U"];
  const days = DAYS.filter((day) => !weekend.includes(day) || timeSlots.some((slot) => slot.days.includes(day)));
  const starts = [...new Set(timeSlots.map((slot) => slot.start))].sort((a, b) => a - b);

  // Sections tab order, so each cell lists its sections the way the file does.
  const shown: Placement[] = [];
  for (const section of sections) {
    const value = schedule.get(section.id);
    if (value === undefined) continue;
    if (filter.room !== "" && value.room !== filter.room) continue;
    if (filter.instructor !== "" && value.instructor !== filter.instructor) continue;
    if (filter.course !== "" && section.course !== filter.course) continue;
    shown.push({ section: section.id, value });
  }

  const rows = starts.map((start) => ({
    start,
    cells: days.map((day) =>
      shown.filter(({ value }) => {
        const slot = mustGet(problem.slotById, value.slot);
        return slot.start === start && slot.days.includes(day);
      }),
    ),
  }));
  const unscheduled = sections.filter((section) => !schedule.has(section.id)).map((section) => section.id);
  return { days, rows, unscheduled };
}

/** The courses with sections this term, in catalog order: the course filter's choices. */
export function offeredCourses(problem: Problem): CourseId[] {
  return problem.input.courses.filter((course) => problem.sectionCount.get(course.id) !== 0).map((course) => course.id);
}
