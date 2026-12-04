/** The agenda of the coming days: planned automation runs, runs booked approximately, reminders, refused runs. */

import { txLegs } from '@/shared/lib/transactions'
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
