/**
 * «Задним числом» in the mock (core `usecases::workflow::backdate`, Q62 reworked 29.11): a run as of a past moment and
 * the catch-up of missed occurrences leave a question «Записать?» per moment; «да» books on that day (at the amount put
 * in), «нет» drops it, the undo takes the questions back.
 */

import { txId, txMeta } from '@/shared/lib/transactions'
import { mockNotices, mockStores, mockTransactions } from '../demo'
import { runs as workflowRuns, waits } from '../workflows/state'
import { bookRun } from './automation-run'
import { localDay, takenDaySet } from './backdate-days'
import { schemeAsRepeat } from './backdate-scheme'
import { listed } from './automation-workflow'
import { forMonthKey } from './salary-seed'
import { automations, fail, iso, now, plannedDates, runs, uuid } from './state'

/** Run id → the moment it runs as of: the journal says «задним числом», the answer books then. */
export const asOfRuns = new Map<string, string>()

const MAX_MISSED = 120
const OPENING = 'opening_balance'

/** `05.09.2026`, as the core words the question. */
const dayLabel = (at: string) => localDay(new Date(at)).split('-').reverse().join('.')

function checkFuture(at: string) {
  if (new Date(at).getTime() > now().getTime()) fail(`as_of_future: ${at} is after now`)
}

/** The first opening-balance operation of an account: before it, the account did not exist. */
function openedAt(storeId: string): number | null {
  const stamps = mockTransactions
    .filter((tx) => txMeta(tx).categories.includes(OPENING))
    .filter((tx) => JSON.stringify(tx).includes(`"${storeId}"`))
    .map((tx) => new Date(txMeta(tx).timestamp).getTime())
  return stamps.length ? Math.min(...stamps) : null
}

function checkAccount(automation: Automation, at: string) {
  const inner = Object.values(automation.template)[0] as { store_id?: string }
  const storeId = inner?.store_id
  const opened = storeId ? openedAt(storeId) : null
  if (opened !== null && new Date(at).getTime() < opened) {
    fail(`as_of_before_account: ${mockStores.find((store) => store.id === storeId)?.name ?? storeId}`)
  }
}

/** The repeat, or the rule on a schedule read as one (Q114). */
const automationOf = (id: string) =>
  automations.find((entry) => entry.id === id) ??
  schemeAsRepeat(id) ??
  fail('as_of_no_schedule: only a workflow on a schedule catches up')

/** The operation a repeat books as of `at`, at the amount put in (else its estimate, marked approximate). */
function operationAsOf(automation: Automation, at: string, amount: string | null, runId: string): Transaction {
  const tx = structuredClone(automation.template) as Transaction
  const varies = automation.amount_mode === 'varies'
  const estimate = varies ? listed(automation).estimate : null
  const inner = 'topup' in tx ? tx.topup : 'payment' in tx ? tx.payment : 'transfer' in tx ? tx.transfer : null
  const value = amount ?? estimate
  if (inner && value) inner.amount = value
  txMeta(tx).id = uuid()
  txMeta(tx).timestamp = at
  txMeta(tx).origin = {
    workflow: {
      workflow_id: automation.id,
      run_id: runId,
      planned_at: at,
      estimated: varies && !amount,
      run_key: null,
    },
  }
  if ('topup' in tx && automation.for_month_offset != null)
    tx.topup.details.for_month = forMonthKey(at, automation.for_month_offset)
  return tx
}

const emptyReport = (run: WorkflowRun): RunReport => ({
  run,
  transactions: [],
  queued: [],
  notices: [],
  events: [],
  reminders: [],
  event_runs: [],
  edge_values: {},
})

/** The question «Записать?» of a repeat as of `at`: an asking run and its wait, nothing booked. */
function ask(automation: Automation, at: string): RunReport {
  const runId = uuid()
  const stamp = iso(now())
  const question = `Записать за ${dayLabel(at)}?`
  const run: WorkflowRun = {
    id: runId,
    workflow_id: automation.id,
    trigger: `schedule as of ${at}`,
    started_at: stamp,
    outcome: { asking: { node_id: 'as_of_ask', question, until: null } },
    created: [],
    queued: 0,
    trace: [],
    dry_run: false,
    as_of: at,
  }
  workflowRuns.unshift(run)
  const waitId = uuid()
  mockNotices.push({
    key: `wf-ask:${waitId}`,
    category: 'automation',
    title: automation.name,
    body: `Нужен ваш ответ: ${question}`,
    link: 'automations-journal',
    at: stamp,
    delivered_at: stamp,
    read: false,
  })
  waits.push({
    id: waitId,
    workflow_id: automation.id,
    run_id: runId,
    node_id: 'as_of_ask',
    resume_at: '',
    memo: '[]',
    trigger: run.trigger,
    kind: 'confirm',
    question,
    created_at: stamp,
    as_of: at,
  })
  asOfRuns.set(runId, at)
  return emptyReport(run)
}

/** The local days a repeat already ran or asked for: a run, an operation it booked, a question still open. */
function ranDays(automationId: string): Set<string> {
  const days = new Set<string>()
  for (const run of runs.filter((entry) => entry.automation_id === automationId))
    days.add(localDay(new Date(run.planned_at)))
  for (const tx of mockTransactions) {
    const origin = txMeta(tx).origin
    if (typeof origin === 'object' && origin && 'workflow' in origin && origin.workflow.workflow_id === automationId) {
      const planned = origin.workflow.planned_at
      if (planned) days.add(localDay(new Date(planned)))
    }
  }
  for (const run of workflowRuns.filter(
    (entry) => entry.workflow_id === automationId && entry.as_of && !cancelled(entry),
  ))
    days.add(localDay(new Date(run.as_of as string)))
  return days
}

const cancelled = (run: WorkflowRun) =>
  typeof run.outcome === 'object' && 'dropped' in run.outcome && run.outcome.dropped.reason === 'cancelled'

/** The planned moments of a repeat after `from` up to now that never ran. */
export function missedOccurrences(id: string, from: string): MissedOccurrence[] {
  checkFuture(from)
  const automation = automationOf(id)
  const [hours, minutes] = (automation.time ?? '09:00').split(':').map(Number)
  const start = new Date(from)
  const ran = ranDays(id)
  const taken = takenDaySet(id)
  // The start day the user picked is offered even when its run was skipped (Q123); later skipped days are not.
  const startDay = localDay(start)
  const offered = (day: string) => !ran.has(day) || (day === startDay && !taken.has(day))
  return plannedDates(
    automation.schedule,
    new Date(start.getFullYear(), start.getMonth(), start.getDate()),
    now(),
    automation.workday_shift,
  )
    .map((date) => {
      date.setHours(hours ?? 9, minutes ?? 0, 0, 0)
      return date
    })
    .filter((date) => date >= start && date <= now() && offered(localDay(date)))
    .slice(0, MAX_MISSED)
    .map((date) => ({ at: date.toISOString(), date: localDay(date), skipped: ran.has(localDay(date)) }))
}

/** The local days after `from` a repeat really covers, oldest first (core `taken_days`). */
export function takenDays(id: string, from: string): string[] {
  automationOf(id)
  const first = localDay(new Date(from))
  const last = localDay(now())
  return [...takenDaySet(id)].filter((day) => day >= first && day <= last).sort()
}

/** One past moment (core `run_workflow_as_of`): refused on a day the repeat really covers (`takenDaySet`). */
function runAsOf(id: string, at: string): RunReport {
  checkFuture(at)
  const automation = automationOf(id)
  const day = localDay(new Date(at))
  if (takenDaySet(id).has(day)) fail(`as_of_already: ${day} already run`)
  checkAccount(automation, at)
  return ask(automation, at)
}

/** «Догнать пропущенные»: every chosen moment must be a missed occurrence, else nothing is asked. */
function catchUp(id: string, ats: string[]): RunReport[] {
  const sorted = [...ats].sort()
  if (!sorted.length) fail('choose at least one moment')
  const missed = new Set(missedOccurrences(id, sorted[0]).map((entry) => entry.at))
  const odd = sorted.find((at) => !missed.has(at))
  if (odd) fail(`as_of_not_missed: ${odd} is not a missed occurrence`)
  for (const at of sorted) checkAccount(automationOf(id), at)
  return sorted.map((at) => ask(automationOf(id), at))
}

/**
 * The answer to a back-dated question (core `answer_workflow_wait` / `answer_with_amount`): «да» books the operation on
 * the question's day at the amount put in, «нет» drops it; `undefined` when the question is not a back-dated one.
 */
export function answerBackdated(input: AnswerWorkflowWaitInput): RunReport | undefined {
  const index = waits.findIndex((entry) => entry.id === input.id && entry.kind === 'confirm' && entry.as_of)
  if (index < 0) return undefined
  if (input.amount !== undefined && Number(input.amount) <= 0) fail('the amount must be above zero')
  const [wait] = waits.splice(index, 1)
  const at = wait.as_of as string
  const automation = automationOf(wait.workflow_id)
  const run = workflowRuns.find((entry) => entry.id === wait.run_id) ?? fail(`workflow run ${wait.run_id}`, 'MISSING')
  if (!input.yes) {
    run.outcome = { dropped: { reason: 'answered_no' } }
    return emptyReport(run)
  }
  const tx = operationAsOf(automation, at, input.amount ?? null, run.id)
  bookRun(automation, tx, run.id, mockTransactions)
  run.outcome = 'done'
  run.created = [txId(tx)]
  return { ...emptyReport(run), transactions: [tx] }
}

/** The undo of a back-dated run or a catch-up: its questions and anything it booked go; its runs stay marked cancelled. */
function undo(runIds: string[]) {
  for (const runId of runIds) {
    if (!asOfRuns.has(runId)) fail(`run ${runId} was not made as of a past moment`)
    for (let index = mockTransactions.length - 1; index >= 0; index--) {
      const meta = txMeta(mockTransactions[index])
      const origin = meta.origin
      if (typeof origin === 'object' && origin && 'workflow' in origin && origin.workflow.run_id === runId)
        mockTransactions.splice(index, 1)
    }
    for (const wait of waits.filter((entry) => entry.run_id === runId)) {
      const notice = mockNotices.findIndex((entry) => entry.key === `wf-ask:${wait.id}`)
      if (notice >= 0) mockNotices.splice(notice, 1)
    }
    for (const run of workflowRuns.filter((entry) => entry.id === runId)) {
      run.outcome = { dropped: { reason: 'cancelled' } }
      run.created = []
    }
    for (const list of [runs, waits] as { id: string; run_id?: string }[][]) {
      for (let index = list.length - 1; index >= 0; index--) {
        const entry = list[index]
        if (entry.id === runId || entry.run_id === runId) list.splice(index, 1)
      }
    }
    asOfRuns.delete(runId)
  }
  return null
}

/** Answer a back-dated command, or `undefined` when `cmd` is not one. */
export function mockBackdate(cmd: string, args: Record<string, unknown> | undefined): unknown {
  const input = args?.input as Record<string, unknown> | undefined
  switch (cmd) {
    case 'run_workflow_as_of':
      return runAsOf(String(input?.id), String(input?.at))
    case 'missed_workflow_occurrences':
      return missedOccurrences(String(input?.id), String(input?.from))
    case 'taken_workflow_days':
      return takenDays(String(input?.id), String(input?.from))
    case 'catch_up_workflow':
      return catchUp(String(input?.id), (input?.ats as string[]) ?? [])
    case 'undo_backdated_runs':
      return undo((args?.runIds as string[]) ?? [])
    default:
      return undefined
  }
}
