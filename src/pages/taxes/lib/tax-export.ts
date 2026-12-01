/** КУДиР section I totals by quarter, then the year (board «Tax export — KUDiR preview»). */
export function kudirQuarters(rows: KudirRow[]): { key: string; quarter: number | null; amount: number }[] {
  const sums = [0, 0, 0, 0]
  for (const row of rows) sums[Math.floor((Number(row.date.slice(5, 7)) - 1) / 3)] += Number(row.income)
  return [
    ...sums.map((amount, index) => ({ key: `q${index + 1}`, quarter: index + 1, amount })),
    { key: 'year', quarter: null, amount: sums.reduce((total, amount) => total + amount, 0) },
  ]
}

/** The warnings as one line's parts: incomes without a document, unsorted incomes, the year still open. */
export function warningCount(warnings: ExportWarnings): number {
  return (warnings.no_document > 0 ? 1 : 0) + (warnings.unsorted > 0 ? 1 : 0) + (warnings.year_open ? 1 : 0)
}
