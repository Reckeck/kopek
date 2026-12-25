/**
 * Where a journal row leads and what it says (Q84): a run that booked operations opens the first one's card, a run
 * that waits opens its «Записать?», any other opens its rule. The words name how it ended: «пропущено — вы ответили
 * «нет»», «отменено», «пропущено: …», «ошибка: …».
 */

import { formatDayMonth } from './format'

export type JournalLink = { kind: 'question'; waitId: string } | { kind: 'tx'; id: string } | { kind: 'rule' }

export function journalLink(entry: JournalEntry): JournalLink {
  if (entry.wait_id) return { kind: 'question', waitId: entry.wait_id }
  const first = entry.tx_ids[0]
  if (first) return { kind: 'tx', id: first }
  return { kind: 'rule' }
}

/** The note the core writes on a run that went on from a «Нет» answer and did nothing. */
export const ANSWERED_NO = 'answered_no'
/** The note of a run of an optional automation that booked nothing: it did not happen, it is no failure. */
export const NOT_HAPPENED = 'not_happened'
/** The reasons of a run that never ran (`RunOutcome::Dropped`), each with its own words. */
const DROP_REASONS = new Set(['off', 'node_removed', 'rate_limit', 'skipped', 'operation_deleted'])

/** A locale key and its params for how the run ended. */
export interface OutcomeText {
  key: string
  params?: Record<string, string>
}

/** The names a failed run's problem is worded with; `''` when the record is not known (any more). */
export interface ProblemNames {
  store: (id: string) => string
  category: (key: string) => string
}

/**
 * A failed run that could not use an account or a category says which one and what to do (owner, 04.12); without a
 * known name the text still reads on, never showing the id.
 */
function problemOutcome(problem: RunProblem, names: ProblemNames | undefined): OutcomeText {
  const kind = problem.code.startsWith('store') ? 'store' : 'category'
  const name = names?.[kind](problem.id) ?? ''
  const key = `journalRun.problem.${problem.code}`
  return name ? { key, params: { name } } : { key: `${key}Unnamed` }
}

export function journalOutcome(entry: JournalEntry, names?: ProblemNames): OutcomeText {
  const note = entry.note
  if (entry.problem && (entry.status === 'failed' || entry.status === 'partial'))
    return problemOutcome(entry.problem, names)
  // A skipped run booked later by «Записать» (Q123): «записано позже · 30 нояб.».
  if (entry.booked_late_at)
    return { key: 'journalRun.bookedLate', params: { date: formatDayMonth(entry.booked_late_at) } }
  if (entry.status === 'skipped' && note === NOT_HAPPENED) return { key: 'journalRun.notHappened' }
  if (entry.status === 'skipped' && note === ANSWERED_NO) return { key: 'journalRun.answeredNo' }
  if (entry.status === 'skipped' && DROP_REASONS.has(note)) return { key: `journalRun.dropped.${note}` }
  if (entry.status === 'skipped' && note) return { key: 'journalRun.skippedBecause', params: { reason: note } }
  if (entry.status === 'rejected') return { key: 'journalRun.noMoney' }
  if (entry.status === 'stopped')
    return note ? { key: 'journalRun.skippedBecause', params: { reason: note } } : { key: 'journalRun.unmet' }
  if ((entry.status === 'failed' || entry.status === 'partial') && note)
    return { key: 'journalRun.error', params: { reason: note } }
  return { key: `automations.status.${entry.status}` }
}

/** Why a skipped row has no «Записать» (Q123): its day already has an operation of the repeat; `null` otherwise. */
export const bookNote = (entry: JournalEntry) => (entry.book === 'day_taken' ? 'journalRun.dayTaken' : null)

/**
 * The day a row is about: for a run made «задним числом», the day it booked as of (the operation's date), with the
 * day it was recorded second; for any other run, the day it ran.
 */
export function journalDays(entry: JournalEntry): { about: string; recorded: string | null } {
  return entry.as_of ? { about: entry.as_of, recorded: entry.at } : { about: entry.at, recorded: null }
}
