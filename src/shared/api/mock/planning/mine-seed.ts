/** The rest of «Мои» in the demo vault (Auto-1 · 1): a transfer repeat, the salary reminder and the BTC alert. */

import { syncWorkflow } from './automation-workflow'
import { alerts, automations, draftOf, iso, now, reminders, runs, uuid } from './state'

/** An optional repeat whose last run did not happen: the journal reads «не было», not an error. */
function seedOptional(transfer: Transaction) {
  const planned = new Date(now())
  planned.setDate(planned.getDate() - 3)
  planned.setHours(9, 0, 0, 0)
  const automation: Automation = {
    id: uuid(),
    name: 'Перевод от друга',
    active: true,
    preset: null,
    schedule: { monthly: { day: planned.getDate() } },
    starts_at: iso(planned),
    template: draftOf(structuredClone(transfer)),
    last_planned_at: iso(planned),
    created_at: iso(planned),
    amount_mode: 'fixed',
    workday_shift: 'none',
    property_id: null,
    estimate: null,
    time: null,
    asks: false,
    optional: true,
  }
  automations.push(automation)
  syncWorkflow(automation)
  runs.push({
    id: uuid(),
    automation_id: automation.id,
    planned_at: iso(planned),
    processed_at: iso(planned),
    outcome: 'skipped',
    estimated: false,
    amount: null,
    symbol: '',
  })
}

/** `transfer`: a booked operation from the bank to the exchange the repeat copies. */
export function seedMine(transfer: Transaction) {
  const start = now()
  const automation: Automation = {
    id: uuid(),
    name: 'Перевод на Bybit',
    active: true,
    preset: null,
    schedule: { monthly: { day: 1 } },
    starts_at: iso(start),
    template: draftOf(transfer),
    last_planned_at: null,
    created_at: iso(start),
    amount_mode: 'fixed',
    workday_shift: 'none',
    property_id: null,
    estimate: null,
    time: null,
    asks: false,
    optional: false,
  }
  automations.push(automation)
  syncWorkflow(automation)
  seedOptional(transfer)
  const due = new Date(start)
  due.setDate(due.getDate() + 1)
  due.setHours(9, 0, 0, 0)
  reminders.push({
    id: uuid(),
    text: 'Должна прийти зарплата',
    due_at: iso(due),
    done: false,
    repeat: null,
    source: null,
    muted: false,
    user_edited: false,
    snoozed_until: null,
    source_key: '',
    pay: null,
  })
  alerts.push({
    id: uuid(),
    asset: { symbol: 'BTC', name: 'Bitcoin', coingecko_id: 'bitcoin', chain: 'bitcoin', contract: null, quote: 'BTC' },
    condition: 'above',
    price: '90000',
    currency: 'usd',
    active: true,
    triggered_at: null,
    repeats: false,
  })
}
