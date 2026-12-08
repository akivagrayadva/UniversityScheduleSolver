import type { SectionId, Value } from "../model/types.ts";

/**
 * One thing the solver did (PLAN.md, Transparency). A run's trace is a
 * plain list of these, in the order they happened; the UI summarizes it
 * and the full list downloads as CSV (M5).
 *
 * Pruning is summarized: one event per section and rule, with a count.
 * The search adds one event per assignment and per backtrack, and one
 * restart event per abandoned attempt (restarts.ts).
 */
export interface TraceEvent {
  /** How many values the search had tried when this happened; 0 for pruning, which comes first. */
  step: number;
  /** The pipeline stage it belongs to. */
  phase: "prune" | "backtrack" | "repair";
  event: "prune" | "assign" | "backtrack" | "restart" | "repair";
  /** The section involved. A restart event (a whole attempt abandoned) has none. */
  section?: SectionId;
  /** The value assigned, given up or repaired. Prune events have none. */
  value?: Value;
  /** Why it happened. For a prune event, the id of the rule that removed the values. */
  reason: string;
  /** For a prune event, how many values that rule removed. */
  count?: number;
}
