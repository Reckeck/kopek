/** The local days «Задним числом» counts as taken in the mock (core `backdate::taken_dates`). */

import { txId, txMeta } from '@/shared/lib/transactions'
import { mockTransactions } from '../demo'
import { runs as workflowRuns, waits } from '../workflows/state'
import { runs } from './state'

export const localDay = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

const liveTx = (id: string) => mockTransactions.some((tx) => txId(tx) === id)

/**
 * The local days «Задним числом» refuses (core `taken_dates`, Q118): a live operation the repeat booked, a question still
 * open, a run that did its job without an operation. A day answered «нет», refused or whose operation was deleted is free.
 */
export function takenDaySet(automationId: string): Set<string> {
  const days = new Set<string>()
  for (const run of runs.filter((entry) => entry.automation_id === automationId)) {
    const outcome = run.outcome
    if (typeof outcome === 'object' && 'created' in outcome && liveTx(outcome.created.tx_id))
      days.add(localDay(new Date(run.planned_at)))
  }
  for (const tx of mockTransactions) {
    const origin = txMeta(tx).origin
    if (typeof origin === 'object' && origin && 'workflow' in origin && origin.workflow.workflow_id === automationId) {
      const planned = origin.workflow.planned_at
      if (planned) days.add(localDay(new Date(planned)))
    }
  }
  for (const run of workflowRuns.filter((entry) => entry.workflow_id === automationId && entry.as_of)) {
    const open = waits.some((wait) => wait.run_id === run.id)
    const done = run.outcome === 'done' && (run.created.length === 0 || run.created.some(liveTx))
    if (open || done) days.add(localDay(new Date(run.as_of as string)))
  }
  return days
}
