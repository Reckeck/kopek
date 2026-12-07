/** The agenda of the coming days: planned automation runs, runs booked approximately, reminders, refused runs. */

import { fiatRef } from '@/shared/lib/asset-ref'
import { txLegs } from '@/shared/lib/transactions'
import { mockStores } from '../demo'
import { estimateOf } from './automation-workflow'
import { bookedLate } from './book-skipped'
import { automations, isRejected, iso, now, plannedDates, reminders, runs } from './state'

export function upcoming(days: number): UpcomingItem[] {
  const until = new Date(now().getTime() + days * 86_400_000)
  const items: UpcomingItem[] = []
  for (const automation of automations.filter((entry) => entry.active)) {
    const estimate = automation.amount_mode === 'varies' ? estimateOf(automation.id) : null
    const dates = plannedDates(automation.schedule, new Date(automation.starts_at), until, automation.workday_shift)
    for (const date of dates) {
      if (date <= now()) continue
      const tx = automation.template as Transaction
      const leg = txLegs(tx).find((entry) => entry.role === 'principal')
      items.push({
        kind: 'automation',
        source_id: automation.id,
        at: iso(date),
        date: iso(date).slice(0, 10),
        title: automation.name,
        store_id: leg?.store_id ?? null,
        amount: estimate ?? leg?.amount ?? null,
        asset: leg?.asset ?? null,
        shortfall: null,
        estimated: automation.amount_mode === 'varies',
      })
    }
  }
  items.push(...loanPayments(until))
  // Booked approximately: waits for the real amount.
  for (const run of runs.filter(
    (entry) => entry.estimated && typeof entry.outcome === 'object' && 'created' in entry.outcome,
  )) {
    const outcome = run.outcome as { created: { tx_id: string } }
    items.push({
      kind: 'unconfirmed_run',
      source_id: outcome.created.tx_id,
      at: run.planned_at,
      date: run.planned_at.slice(0, 10),
      title: automations.find((entry) => entry.id === run.automation_id)?.name ?? '',
      store_id: null,
      amount: run.amount,
      asset: assetOf(run.automation_id),
      shortfall: null,
      estimated: true,
    })
  }
  for (const reminder of reminders.filter((entry) => !entry.done && new Date(entry.due_at) <= until)) {
    items.push({
      kind: 'reminder',
      source_id: reminder.id,
      at: reminder.due_at,
      date: reminder.due_at.slice(0, 10),
      title: reminder.text,
      store_id: null,
      amount: null,
      asset: null,
      shortfall: null,
      estimated: false,
    })
  }
  for (const run of runs.filter((entry) => isRejected(entry.outcome) && !bookedLate(entry.id))) {
    items.push({
      kind: 'rejected_run',
      source_id: run.id,
      at: run.planned_at,
      date: run.planned_at.slice(0, 10),
      title: automations.find((entry) => entry.id === run.automation_id)?.name ?? '',
      store_id: null,
      amount: null,
      asset: null,
      shortfall: null,
      estimated: false,
    })
  }
  return items.sort((left, right) => left.at.localeCompare(right.at))
}

/** The asset an automation books, for a line without its own. */
function assetOf(automationId: string): AssetRef | null {
  const template = automations.find((entry) => entry.id === automationId)?.template
  return template ? (txLegs(template as Transaction)[0]?.asset ?? null) : null
}

/**
 * Like the core's agenda: a loan with a monthly payment and its day is due on that day of every month ahead (the last
 * day of a shorter month); the money goes out, so the amount is negative.
 */
function loanPayments(until: Date): UpcomingItem[] {
  const items: UpcomingItem[] = []
  const today = now()
  for (const store of mockStores.filter((entry) => entry.kind === 'liability' && !entry.archived)) {
    const terms = store.liability
    if (!terms?.monthly_payment || !terms.due_day) continue
    for (let ahead = 0; ; ahead += 1) {
      const lastDay = new Date(today.getFullYear(), today.getMonth() + ahead + 1, 0).getDate()
      const due = new Date(today.getFullYear(), today.getMonth() + ahead, Math.min(terms.due_day, lastDay), 12)
      if (due > until) break
      if (due <= today) continue
      const day = `${due.getFullYear()}-${String(due.getMonth() + 1).padStart(2, '0')}-${String(due.getDate()).padStart(2, '0')}`
      items.push({
        kind: 'loan_payment',
        source_id: store.id,
        at: iso(due),
        date: day,
        title: store.name,
        store_id: store.id,
        amount: `-${terms.monthly_payment}`,
        asset: store.currency ? fiatRef(store.currency) : null,
        shortfall: null,
        estimated: false,
      })
    }
  }
  return items
}
