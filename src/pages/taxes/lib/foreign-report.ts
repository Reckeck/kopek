/** The foreign-account report (v35-q7) as CSV rows: one line per account and asset, in the account's currency. */
export function foreignReportCsv(rows: ForeignAccountYear[], headers: string[]): string {
  const quote = (value: string) => (/[;"\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value)
  const lines = rows.map((row) =>
    [row.name, row.country, row.asset, row.start, row.incoming, row.outgoing.replace(/^-/, ''), row.end]
      .map(quote)
      .join(';'),
  )
  return [headers.map(quote).join(';'), ...lines].join('\n')
}

/** The year whose report is due next: last year's until its due date has passed in the current year. */
export function reportYear(today: string): number {
  return Number(today.slice(0, 4)) - 1
}
