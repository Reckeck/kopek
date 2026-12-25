/**
 * «Записать» on a skipped run in the mock (core `usecases::workflow::book_skipped`, Q123): the planned day of a skipped
 * run of a repeat is booked now, the back-dated way (a question as of that moment answered «да» at once); the run made
 * carries `books_run`, the journal hides it and shows the skipped run «записано позже».
 */

import { NOT_HAPPENED } from '@/shared/lib/journal-run'
import { txId } from '@/shared/lib/transactions'
import { mockTransactions } from '../demo'
import { runs as workflowRuns, waits, workflows } from '../workflows/state'
import { answerBackdated, mockBackdate } from './backdate'
import { localDay, takenDaySet } from './backdate-days'
import { moneyOf, noMoney } from './card-money'
import { automations, fail, runs } from './state'

/** The skipped run behind a journal row: the repeat it belongs to and the moment it was planned for. */
type Skipped = { automationId: string; at: string }

const SKIPPED_STATUSES: JournalStatus[] = ['skipped', 'rejected', 'failed', 'stopped']

const isRepeat = (id: string) =>
  automations.some((entry) => entry.id === id) || workflows.some((entry) => entry.id === id && entry.automation)

/** The planned moment of a workflow run: its `as_of`, else the moment of its schedule trigger. */
function plannedOf(run: WorkflowRun): string | null {
  if (run.as_of) return run.as_of
  if (typeof run.outcome === 'object' && 'rejected' in run.outcome && run.outcome.rejected.planned_at)
    return run.outcome.rejected.planned_at
  const moment = run.trigger.startsWith('schedule ') ? run.trigger.slice(9).split(' ')[0] : ''
  return moment && !Number.isNaN(new Date(moment).getTime()) ? moment : null
}

function skippedOf(entry: JournalEntry): Skipped | null {
  // «Не было» of an optional repeat offers no «Записать» in the demo: nothing was expected to be booked.
  if (!SKIPPED_STATUSES.includes(entry.status) || entry.note === NOT_HAPPENED || !isRepeat(entry.source_id)) return null
  const run = runs.find((known) => known.id === entry.id)
  if (run) return { automationId: run.automation_id, at: run.planned_at }
  const workflowRun = workflowRuns.find((known) => known.id === entry.id)
  const at = workflowRun ? plannedOf(workflowRun) : null
  return workflowRun && at ? { automationId: workflowRun.workflow_id, at } : null
}

const liveTx = (id: string) => mockTransactions.find((tx) => txId(tx) === id)

/** The run that booked `runId` later and still has a live operation. */
export const bookedLate = (runId: string) =>
  workflowRuns.find((run) => run.books_run === runId && run.created.some((id) => liveTx(id)))

/** A run whose operations were all deleted («Отменить запись», Q123). */
function operationsDeleted(runId: string): boolean {
  const run = workflowRuns.find((known) => known.id === runId)
  return Boolean(run?.created.length && !run.created.some((id) => liveTx(id)))
}

/** A done run whose operations were all deleted reads skipped again (core `OPERATION_DELETED`). */
const deletedAsSkipped = (entry: JournalEntry): JournalEntry =>
  entry.status === 'done' && operationsDeleted(entry.id)
    ? { ...entry, status: 'skipped', note: 'operation_deleted', tx_ids: [], money: noMoney() }
    : entry

/** The journal as the core lists it after Q123: the runs that booked a skipped one are part of its row. */
export function withBookedLate(entries: JournalEntry[]): JournalEntry[] {
  const hidden = new Set(workflowRuns.filter((run) => run.books_run).map((run) => run.id))
  return entries
    .filter((entry) => !hidden.has(entry.id))
    .map((shown) => {
      const entry = deletedAsSkipped(shown)
      const late = bookedLate(entry.id)
      if (late) {
        const txIds = late.created.filter((id) => liveTx(id))
        const tx = liveTx(txIds[0] ?? '')
        return {
          ...entry,
          status: 'done',
          note: '',
          booked_late_at: late.started_at,
          tx_ids: txIds,
          money: tx ? moneyOf(tx) : noMoney(),
        }
      }
      const skipped = skippedOf(entry)
      if (!skipped) return entry
      const taken = takenDaySet(skipped.automationId).has(localDay(new Date(skipped.at)))
      return { ...entry, book: taken ? 'day_taken' : 'available' }
    })
}

/** «Записать» (core `book_skipped_run`): refused for a row that is not a skipped run of a repeat or a day already booked. */
export function bookSkippedRun(input: BookSkippedRunInput): RunReport[] {
  if (bookedLate(input.run_id)) fail(`as_of_already: run ${input.run_id} already booked`)
  const entry: JournalEntry = {
    id: input.run_id,
    kind: 'repeat',
    source_id:
      runs.find((run) => run.id === input.run_id)?.automation_id ??
      workflowRuns.find((run) => run.id === input.run_id)?.workflow_id ??
      '',
    name: '',
    at: '',
    status: statusOf(input.run_id),
    money: noMoney(),
    wait_id: null,
    note: '',
    tx_ids: [],
  }
  const skipped = skippedOf(entry) ?? fail(`book_not_skipped: ${input.run_id}`)
  const asked = mockBackdate('run_workflow_as_of', { input: { id: skipped.automationId, at: skipped.at } }) as RunReport
  const wait =
    waits.find((known) => known.run_id === asked.run.id) ?? fail(`question of run ${asked.run.id}`, 'MISSING')
  const answered = answerBackdated({ id: wait.id, yes: true, amount: input.amount }) ?? fail('the question went')
  answered.run.books_run = input.run_id
  return [answered]
}

function statusOf(runId: string): JournalStatus {
  const run = runs.find((known) => known.id === runId)
  if (run)
    return run.outcome === 'skipped'
      ? 'skipped'
      : typeof run.outcome === 'object' && 'created' in run.outcome
        ? 'done'
        : 'rejected'
  const outcome = workflowRuns.find((known) => known.id === runId)?.outcome ?? fail(`workflow run ${runId}`, 'MISSING')
  if (outcome === 'done') return operationsDeleted(runId) ? 'skipped' : 'done'
  if ('failed' in outcome) return 'failed'
  if ('stopped' in outcome) return 'stopped'
  if ('rejected' in outcome) return 'rejected'
  if ('dropped' in outcome) return outcome.dropped.reason === 'cancelled' ? 'cancelled' : 'skipped'
  return 'asking'
}
