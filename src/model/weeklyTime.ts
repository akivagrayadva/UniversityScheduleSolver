import type { Day, Minutes, WeeklyTime } from "./types.ts";

/**
 * Reading and writing weekly times as text: "09:00", "MWF",
 * "MWF 09:00-09:50". The parsers return null for anything they cannot read
 * and leave the wording of error messages to validation (src/io/).
 */

/** Every day letter, in week order. R = Thursday, S = Saturday, U = Sunday. */
export const DAYS: readonly Day[] = ["M", "T", "W", "R", "F", "S", "U"];

// ---- Clock times -----------------------------------------------------------

/**
 * "09:00" or "9:00" -> 540 (minutes since midnight). 24-hour only, as
 * PLAN.md says, so "9:00 AM" is null rather than a guess.
 */
export function parseClock(text: string): Minutes | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(text.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

/** 540 -> "09:00". Always two digits each, so ids are written one way only. */
export function formatClock(time: Minutes): string {
  const twoDigits = (n: number) => String(n).padStart(2, "0");
  return `${twoDigits(Math.floor(time / 60))}:${twoDigits(time % 60)}`;
}

// ---- Days ------------------------------------------------------------------

/**
 * "MWF" -> ["M", "W", "F"]. Forgiving about case and order ("wmf" works),
 * returned in week order. Null for a blank, an unknown letter (including
 * "TH" for Thursday, which is R) or a repeated day.
 */
export function parseDays(text: string): Day[] | null {
  const letters = text.trim().toUpperCase().split("");
  if (letters.length === 0) return null;
  if (new Set(letters).size !== letters.length) return null; // repeated day
  if (!letters.every(isDay)) return null;
  // Rebuild from DAYS, not from the input, to get week order.
  return DAYS.filter((day) => letters.includes(day));
}

function isDay(letter: string): letter is Day {
  return (DAYS as readonly string[]).includes(letter);
}

// ---- Whole weekly times ----------------------------------------------------

/**
 * { days: [M, W, F], start: 540, end: 590 } -> "MWF 09:00-09:50". This is
 * a time slot's id (TimeSlotId), and also how messages show a blackout
 * window: "Common Hour (W 12:00-13:30)".
 */
export function formatWeeklyTime(time: WeeklyTime): string {
  const days = DAYS.filter((day) => time.days.includes(day)).join("");
  return `${days} ${formatClock(time.start)}-${formatClock(time.end)}`;
}

/**
 * A slot as written on the Instructors tab: the full form "MWF 09:00-09:50",
 * or the short form "MWF 09:00" with no end. Validation then matches it
 * against the TimeSlots tab (the short form must match exactly one slot).
 */
export interface SlotRef {
  days: Day[];
  start: Minutes;
  /** Absent for the short form. */
  end?: Minutes;
}

/** "MWF 09:00-09:50" or "MWF 09:00" -> SlotRef; null if it is neither. */
export function parseSlotRef(text: string): SlotRef | null {
  const parts = text.trim().split(/\s+/);
  if (parts.length !== 2) return null; // must be exactly: days, then time

  const days = parseDays(parts[0]);
  const [startText, endText, ...extra] = parts[1].split("-");
  const start = parseClock(startText);
  if (!days || start === null || extra.length > 0) return null;

  if (endText === undefined) return { days, start }; // short form
  const end = parseClock(endText);
  return end === null ? null : { days, start, end };
}
