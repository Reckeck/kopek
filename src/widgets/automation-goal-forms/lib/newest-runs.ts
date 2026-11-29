import { journalDays } from '@/shared/lib/journal-run'

/** The last `count` runs, newest first by the day each is about (a back-dated one by its own day), then by when it ran. */
export function newestRuns(runs: JournalEntry[], count: number): JournalEntry[] {
  return [...runs]
    .sort(
      (left, right) =>
        journalDays(right).about.localeCompare(journalDays(left).about) || right.at.localeCompare(left.at),
    )
    .slice(0, count)
}
