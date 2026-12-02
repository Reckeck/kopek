/** The report's lines as the view lists them: the ones in the total first, then the lines kept apart (a service charge). */
export function splitRows(rows: TaxPaidRow[]): { counted: TaxPaidRow[]; apart: TaxPaidRow[] } {
  return { counted: rows.filter((row) => row.in_total), apart: rows.filter((row) => !row.in_total) }
}

/** The text key of a line: its own name from the receipt, else the name of its kind. */
export function rowTitleKey(row: TaxPaidRow): string {
  return `taxesPaid.kind.${row.kind}`
}
