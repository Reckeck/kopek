import { RUN_ERRORS } from '@/widgets/automation-list'
import { dateFormat, formatDayMonth, TIME_CYCLE } from '@/shared/lib/format'

/** The journal's chips (board 1032412, Q84): everything, what waits for the user, what ran, what did not, what broke. */
export type JournalShow = 'all' | 'waiting' | 'done' | 'skipped' | 'errors'
export const JOURNAL_SHOWS: JournalShow[] = ['all', 'waiting', 'done', 'skipped', 'errors']

const WAITING: JournalStatus[] = ['asking', 'waiting']
const ERRORS = RUN_ERRORS
const DONE: JournalStatus[] = ['done', 'shown']

export function shows(entry: JournalEntry, show: JournalShow): boolean {
  const waits = entry.wait_id !== null || WAITING.includes(entry.status)
  if (show === 'waiting') return waits
  if (show === 'errors') return ERRORS.includes(entry.status)
  if (show === 'done') return DONE.includes(entry.status)
  if (show === 'skipped') return !waits && !DONE.includes(entry.status) && !ERRORS.includes(entry.status)
  return true
}

/** A run's round icon: a clock waits, a tick done, a dash skipped or turned down, a sign broke. */
export type RunMark = 'wait' | 'done' | 'skip' | 'error'
export function runMark(entry: JournalEntry): RunMark {
  if (entry.wait_id !== null || WAITING.includes(entry.status)) return 'wait'
  if (ERRORS.includes(entry.status)) return 'error'
  if (entry.status === 'done' || entry.status === 'shown') return 'done'
  return 'skip'
}

export interface JournalDay {
  key: string
  /** `today`, `yesterday` or the day spelled out: `5 ноября`. */
  label: { relative: 'today' | 'yesterday' } | { day: string }
  entries: JournalEntry[]
}

const dayKey = (date: Date) => `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`

/** The runs by local day, the newest first, as the journal gives them. */
export function groupByDay(entries: readonly JournalEntry[], now: Date = new Date()): JournalDay[] {
  const today = dayKey(now)
  const yesterday = dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))
  const days = new Map<string, JournalDay>()
  for (const entry of entries) {
    const key = dayKey(new Date(entry.at))
    let day = days.get(key)
    if (!day) {
      const relative = key === today ? 'today' : key === yesterday ? 'yesterday' : null
      day = { key, label: relative ? { relative } : { day: formatDayMonth(entry.at) }, entries: [] }
      days.set(key, day)
    }
    day.entries.push(entry)
  }
  return [...days.values()]
}

/** `10:02`. */
export const runTime = (iso: string) =>
  dateFormat({ hour: '2-digit', minute: '2-digit', hourCycle: TIME_CYCLE }).format(new Date(iso))
