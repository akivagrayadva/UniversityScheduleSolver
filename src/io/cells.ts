/**
 * Reading spreadsheet cells. A row arrives as { column: cell }, and a cell
 * may be text, a number (a spreadsheet may store "60" or a course id like
 * 101 as a number), or missing. Every reader trims, accepts text or numbers
 * alike, and never throws: a bad cell gives null and a problem message.
 */

/** Reads the cells of one row, collecting a message for every bad cell. */
export interface CellReader {
  /**
   * One message per bad cell, in the order they were read, without the tab
   * or row ("capacity 'abc' is not a whole number"). readRows (tabs.ts)
   * adds the tab and row when it logs them: "Rooms row 3: ...".
   */
  readonly problems: string[];
  /** Required text. Null if blank. */
  text(column: string): string | null;
  /** Text that may be left blank: "" if it is. */
  optionalText(column: string): string;
  /** A required whole number, at least `min`. Accepts 60 or "60". */
  wholeNumber(column: string, min: number): number | null;
  /** A comma list, each item trimmed, empty items dropped. Blank gives []. */
  list(column: string): string[];
  /** One of `options`, ignoring case; returns the option's own spelling. */
  choice<T extends string>(column: string, options: readonly T[]): T | null;
}

export function readCells(row: Record<string, unknown>): CellReader {
  const problems: string[] = [];

  /** The cell as trimmed text, "" if blank; null (with a problem) if unreadable. */
  const read = (column: string): string | null => {
    const text = asText(row[column]);
    if (text === null) problems.push(`${column} can't be read (expected text or a number)`);
    return text;
  };

  /** Like read, but a blank is a problem too. */
  const required = (column: string): string | null => {
    const text = read(column);
    if (text === "") problems.push(`${column} is blank`);
    return text === "" ? null : text;
  };

  return {
    problems,
    text: required,
    optionalText: (column) => read(column) ?? "",

    wholeNumber(column, min) {
      const text = required(column);
      if (text === null) return null;
      // Digits only: rules out "12.5", "-3", "1e3" and "3 seats" in one check.
      if (!/^\d+$/.test(text)) {
        problems.push(`${column} '${text}' is not a whole number`);
        return null;
      }
      const value = Number(text);
      if (value < min) {
        problems.push(`${column} '${text}' must be at least ${min}`);
        return null;
      }
      return value;
    },

    list: (column) =>
      (read(column) ?? "")
        .split(",")
        .map((item) => item.trim())
        .filter((item) => item !== ""),

    choice<T extends string>(column: string, options: readonly T[]): T | null {
      const text = required(column);
      if (text === null) return null;
      const match = options.find((option) => option.toLowerCase() === text.toLowerCase());
      if (match === undefined) {
        problems.push(`${column} '${text}' must be one of: ${options.join(", ")}`);
        return null;
      }
      return match;
    },
  };
}

/**
 * True if every cell in the row is blank, like the empty rows a spreadsheet
 * often has after the last real one. Validation skips these silently.
 */
export function isBlankRow(row: Record<string, unknown>): boolean {
  return Object.values(row).every((cell) => asText(cell) === "");
}

/** A cell as trimmed text: "" for blank or missing, null if it is not text or a number. */
function asText(cell: unknown): string | null {
  if (cell === undefined || cell === null) return "";
  if (typeof cell === "string") return cell.trim();
  if (typeof cell === "number") return String(cell);
  return null;
}
