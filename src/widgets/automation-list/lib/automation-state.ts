/** Run statuses that mean a run broke. */
export const RUN_ERRORS: readonly JournalStatus[] = ['failed', 'partial']

/** How many automations stand switched on. */
export function activeCount(items: readonly MineItem[]): number {
  return items.filter((item) => item.active).length
}

/** How many automations broke on their last run: the newest journal entry of each, whichever of them broke. */
export function failedCount(entries: readonly JournalEntry[]): number {
  const latest = new Map<string, JournalEntry>()
  for (const entry of entries) {
    const key = `${entry.kind}:${entry.source_id}`
    const seen = latest.get(key)
    if (!seen || entry.at > seen.at) latest.set(key, entry)
  }
  return [...latest.values()].filter((entry) => RUN_ERRORS.includes(entry.status)).length
}
