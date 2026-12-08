/**
 * Shared test helpers for the validation tests (tabs.test.ts,
 * validateCatalog.test.ts, and later validateTerm.test.ts). Test-only:
 * excluded from coverage, never imported by app code.
 */
import { formatMessage, type MessageLog, type Row } from "../io/tabs.ts";

/** A fresh, empty message log. */
export const emptyLog = (): MessageLog => ({ errors: [], notes: [] });

/** Runs one tab checker; returns its result and its messages as the admin would read them. */
export const run = <T>(validate: (rows: Row[], log: MessageLog) => T, rows: Row[]) => {
  const log = emptyLog();
  const value = validate(rows, log);
  return { value, errors: log.errors.map(formatMessage), notes: log.notes.map(formatMessage) };
};

/** The ids of validated items, as the id set a reference check takes. */
export const ids = (items: { id: string }[]): Set<string> => new Set(items.map((item) => item.id));
