/**
 * Shared types for Course Correction.
 *
 * These describe data AFTER io/validateInput.ts has checked it. Nothing here
 * is raw spreadsheet text: times are minutes, day lists are arrays, and every
 * id refers to something that exists. Code downstream of validation trusts
 * these types and does not re-check them.
 */

// ---- Ids -------------------------------------------------------------------
// Plain strings, because every institution names things its own way. The
// alias names document intent only: TypeScript will NOT stop a CourseId being
// passed where a SectionId is expected, so keep the names straight.

export type CourseId = string;
export type SectionId = string;
export type InstructorId = string;
export type RoomId = string;
/**
 * A slot is identified by its time, always written the same way:
 * days in M T W R F S U order, then 24-hour start-end, e.g. "MWF 09:00-09:50".
 * Built by validation from the slot's WeeklyTime, never typed by hand.
 */
export type TimeSlotId = string;

// ---- Time ------------------------------------------------------------------

/** One weekday letter. R = Thursday, S = Saturday, U = Sunday. */
export type Day = "M" | "T" | "W" | "R" | "F" | "S" | "U";

/** Minutes since midnight, e.g. "09:50" -> 590. */
export type Minutes = number;

/**
 * A repeating weekly time: which days, from when to when. Shared by time
 * slots and blackout windows so one overlap test serves both.
 */
export interface WeeklyTime {
  days: Day[];
  start: Minutes;
  /** Exclusive: 09:00-09:50 and 09:50-10:40 do not overlap. */
  end: Minutes;
}

/** A meeting block from the TimeSlots tab. */
export interface TimeSlot extends WeeklyTime {
  /** Derived from days/start/end; see TimeSlotId. */
  id: TimeSlotId;
  /** Matched against Section.slotGroup by plain string equality, e.g. "MWF50". */
  group: string;
  primeTime: boolean;
}

/** A blocked-off window from the Blackouts tab, e.g. Common Hour. */
export interface Blackout extends WeeklyTime {
  name: string;
  /** Never = hard (touching slots are removed); Avoid = soft penalty. */
  rule: "Never" | "Avoid";
}

// ---- Catalog (reusable from term to term) -----------------------------------

/**
 * Class standing by year of study: 0 not given, Freshman 1, Sophomore 2,
 * Junior 3, Senior 4, Graduate 5. Sets a floor on prerequisite depth of
 * max(level - 1, 0), so first-year and unlabeled courses both start at 0.
 */
export type Level = 0 | 1 | 2 | 3 | 4 | 5;

/** A catalog entry (ENG 201). Never stands in for a Section (ENG 201-01). */
export interface Course {
  id: CourseId;
  title?: string;
  /** 0 when the Courses tab leaves it blank or says 0. */
  level: Level;
}

/** One row of the Prerequisites tab: `course` needs `requires`. */
export interface Prerequisite {
  course: CourseId;
  requires: CourseId;
  /** prereq = taken in an earlier term; coreq = taken in the same term. */
  type: "prereq" | "coreq";
}

/** Courses students commonly take in the same term with no prerequisite link. */
export interface TakeTogetherGroup {
  id: string;
  courses: CourseId[];
}

/** One row of the Qualifications tab: `instructor` can teach `course`. */
export interface Qualification {
  instructor: InstructorId;
  course: CourseId;
}

export interface Instructor {
  id: InstructorId;
  name: string;
  maxSections: number;
  unavailableSlots: TimeSlotId[];
  /** Empty means no preference, not "prefers nothing". */
  preferredSlots: TimeSlotId[];
}

export interface Room {
  id: RoomId;
  capacity: number;
  /** Trimmed, lowercased feature names, e.g. ["computers", "projector"]. */
  features: string[];
  /** Courses allowed to use this room. Empty means open to any course. */
  restrictedTo: CourseId[];
}

// ---- This term -------------------------------------------------------------

/** One scheduled meeting of a course this term (ENG 201-01). */
export interface Section {
  id: SectionId;
  course: CourseId;
  enrollment: number;
  /** Only slots whose TimeSlot.group equals this are allowed. */
  slotGroup: string;
  /** Trimmed, lowercased; the room must have every one. */
  requiredFeatures: string[];
  /** Pinned instructor, if the Sections tab names one. */
  instructor?: InstructorId;
}

/** Sections that must not meet at overlapping times, e.g. a lecture and its lab. */
export interface ConflictGroup {
  id: string;
  sections: SectionId[];
}

/** The soft constraints an admin can weight on the Settings tab. */
export type SoftConstraintId =
  | "primeTime"
  | "blackoutAvoid"
  | "instructorPreference"
  | "roomFit"
  | "sectionSpread"
  | "takeTogetherOverlap";

export type Priority = "Off" | "Low" | "Medium" | "High";

/**
 * A priority for every soft constraint. Rows missing from the Settings tab
 * get PLAN's defaults (High for takeTogetherOverlap and blackoutAvoid,
 * Medium for the rest); the Review step shows them all.
 */
export type Settings = Record<SoftConstraintId, Priority>;

// ---- Validated input -------------------------------------------------------

/**
 * Everything io/validateInput.ts produces: one field per spreadsheet tab,
 * every row checked and every id resolved. buildProblem starts from this.
 */
export interface ValidInput {
  courses: Course[];
  /** Empty if the Prerequisites tab is left out. */
  prerequisites: Prerequisite[];
  /** The TakeTogether tab's (group, course) rows, gathered into groups. */
  takeTogether: TakeTogetherGroup[];
  qualifications: Qualification[];
  instructors: Instructor[];
  rooms: Room[];
  timeSlots: TimeSlot[];
  /** Empty if the Blackouts tab is left out. */
  blackouts: Blackout[];
  sections: Section[];
  /** The ConflictGroups tab's (group, section) rows, gathered into groups. */
  conflictGroups: ConflictGroup[];
  /** Every soft constraint; rows left out are filled with defaults (and noted). */
  settings: Settings;
}

// ---- The CSP problem -------------------------------------------------------

/**
 * Everything the constraints need, built once from a ValidInput by
 * io/buildProblem.ts: the input itself, lookups by id, and a few
 * precomputed tables.
 *
 * Rule (PROJECT-CONTEXT, Decisions): a constraint's check() uses only
 * `input` and the id lookups, computing anything else the obvious way;
 * localCost() may also use the tables, for speed. So a table built wrong
 * makes the two disagree instead of hiding in both.
 *
 * More fields arrive only with the milestone that uses them.
 */
export interface Problem {
  input: ValidInput;
  sectionById: Map<SectionId, Section>;
  slotById: Map<TimeSlotId, TimeSlot>;
  roomById: Map<RoomId, Room>;
  instructorById: Map<InstructorId, Instructor>;
  /** Every slot -> every slot that overlaps it, itself included. */
  overlapping: Map<TimeSlotId, Set<TimeSlotId>>;
  /** Every section -> the conflict groups that list it (possibly none). */
  conflictGroupsOf: Map<SectionId, ConflictGroup[]>;
  /**
   * Every catalogue course -> its depth in the prerequisite graph (longest
   * chain, with the level floor). For the solver's deepest-first ordering;
   * no constraint reads it.
   */
  depthOf: Map<CourseId, number>;
  /**
   * Every catalogue course -> the courses it should not overlap with, and
   * each pair's weight (explicit and take-together pairs only; sequential
   * and neutral pairs are free, so absent). Stored both ways round, so a
   * lookup works from either course. For takeTogetherOverlap's localCost.
   */
  pairWeight: Map<CourseId, Map<CourseId, number>>;
  /** Every catalogue course -> how many sections it has this term (0 if none). */
  sectionCount: Map<CourseId, number>;
}

// ---- Results ---------------------------------------------------------------

/** The solver's choice for one section: when, where, and who (a CSP value). */
export interface Value {
  slot: TimeSlotId;
  room: RoomId;
  instructor: InstructorId;
}

/**
 * Each placed section's value. May be partial: a section with no entry is
 * unscheduled (unplaceable, or not assigned yet).
 */
export type Schedule = Map<SectionId, Value>;

/** The hard constraints, one file each in constraints/hard/. */
export type HardConstraintId =
  | "slotGroup"
  | "roomCapacity"
  | "roomFeatures"
  | "roomRestriction"
  | "instructorQualified"
  | "instructorAvailable"
  | "blackoutNever"
  | "roomClash"
  | "instructorClash"
  | "conflictGroup"
  | "instructorMaxLoad";

/** One broken rule, found by a constraint's check() or by the checker. */
export interface Violation {
  /** "unscheduled" is reported by the checker for a section with no value. */
  constraint: HardConstraintId | SoftConstraintId | "unscheduled";
  kind: "hard" | "soft";
  /** Every section involved, so the UI can highlight them all. */
  sections: SectionId[];
  /** Unweighted penalty; Settings priorities are applied later, in cost.ts. */
  cost: number;
  /** Plain language for the admin, e.g. "ENG 201-01 and ENG 350-01 both meet MWF 10:00." */
  message: string;
}
