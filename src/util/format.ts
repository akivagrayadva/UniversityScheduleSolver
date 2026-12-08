/**
 * A cost or weight for the admin to read: at most 2 decimal places, no
 * trailing zeros ("1.5", "0.38", "20"). Costs like room fit's empty-seat
 * fractions would otherwise print as 4.341666666666667.
 */
export function formatNumber(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  // -0.001 rounds to -0, which should read as plain 0.
  return String(rounded === 0 ? 0 : rounded);
}
