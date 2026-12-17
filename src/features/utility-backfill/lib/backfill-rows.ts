import { decimalSub } from '@/shared/lib/decimal'

/** A row of the plan with the reading before it: `reading − consumption`, `null` while the month cannot be counted. */
export interface BackfillLine {
  period: string
  paid: string
  previous: string | null
  reading: string | null
  consumption: string | null
  issue: FromSumIssue | null
}

export function backfillLines(rows: BackfillRow[]): BackfillLine[] {
  return rows.map((row) => ({
    period: row.period,
    paid: String(row.paid),
    previous:
      row.reading !== null && row.consumption !== null
        ? decimalSub(String(row.reading), String(row.consumption))
        : null,
    reading: row.reading === null ? null : String(row.reading),
    consumption: row.consumption === null ? null : String(row.consumption),
    issue: row.issue,
  }))
}

/** What «Записать» will write: the months that got a reading. */
export const writable = (lines: BackfillLine[]) => lines.filter((line) => line.reading !== null)
