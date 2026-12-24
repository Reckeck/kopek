/** A journal outcome after which both devices hold the same data: a batch taken in or sent out. */
const SYNCED: ReadonlySet<SyncJournalOutcome> = new Set(['applied', 'sent'])

/**
 * The last successful sync, read from the same journal the history lists, or null when none succeeded: the hero and
 * the lines below never disagree.
 */
export function latestSync(journal: readonly Pick<SyncJournalEntry, 'at' | 'outcome'>[]): string | null {
  return journal.reduce<string | null>(
    (best, entry) => (SYNCED.has(entry.outcome) && (!best || entry.at > best) ? entry.at : best),
    null,
  )
}

/** The journal lines by their calendar day, newest day first (board 417940: «Сегодня», «Вчера»). */
export function byDay<Row extends { at: string }>(rows: readonly Row[]): { day: string; rows: Row[] }[] {
  const groups = new Map<string, Row[]>()
  for (const row of rows) {
    const at = new Date(row.at)
    const day = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`
    const list = groups.get(day) ?? []
    list.push(row)
    groups.set(day, list)
  }
  return [...groups.entries()]
    .sort(([left], [right]) => right.localeCompare(left))
    .map(([day, list]) => ({ day, rows: list }))
}
