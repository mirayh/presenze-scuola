// Returns today's date as "YYYY-MM-DD".
// This format sorts correctly as plain text, which is what makes
// range queries on the `data` field work.
export function oggi(): string {
  return new Date().toISOString().slice(0, 10);
}