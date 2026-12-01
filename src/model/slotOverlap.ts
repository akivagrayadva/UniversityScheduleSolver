import type { WeeklyTime } from "./types.ts";

/**
 * True when two weekly times meet at the same moment: they share at least
 * one day AND their time ranges overlap. Takes any WeeklyTime, so the same
 * test serves slot vs. slot and slot vs. blackout window.
 *
 * End times are exclusive: 09:00-09:50 and 09:50-10:40 do not overlap.
 */
export function weeklyTimesOverlap(a: WeeklyTime, b: WeeklyTime): boolean {
  return shareADay(a, b) && rangesOverlap(a, b);
}

function shareADay(a: WeeklyTime, b: WeeklyTime): boolean {
  return a.days.some((day) => b.days.includes(day));
}

/**
 * Two ranges overlap unless one ends at or before the moment the other
 * starts. Using < (not <=) is what makes the end exclusive.
 */
function rangesOverlap(a: WeeklyTime, b: WeeklyTime): boolean {
  return a.start < b.end && b.start < a.end;
}
