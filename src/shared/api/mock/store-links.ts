/** What still holds an account, as `kopek_money::store_links` (the kinds the mock keeps data for). */

import { txId } from '@/shared/lib/transactions'
import { mockFilterTxs, mockStores } from './demo'
import { utilities } from './planning/state'
import { mockTemplates } from './planning/template-store'
import { mockPropertyLinks } from './property-links'
import { PROPERTY_REMINDER_KINDS, mockOwnAutomations } from './property-cascade'
import { reminders } from './planning/state'

const ORDER: StoreLink['kind'][] = [
  'sub_account',
  'account',
  'operation',
  'utility',
  'workflow',
  'template',
  'reminder',
]

const card = (kind: string, id: string) => `open:${kind}:${id}`

export function mockStoreLinks(id: string): StoreLink[] {
  const links: StoreLink[] = []
  const add = (kind: StoreLink['kind'], key: string, title: string, link?: string, goesWith = false) => {
    const kept = links.find((entry) => entry.kind === kind && entry.id === key)
    if (kept) kept.count += 1
    else links.push({ kind, id: key, title, count: 1, link, ...(goesWith ? { goes_with: true } : {}) })
  }
  for (const store of mockStores) {
    if (store.id === id) continue
    if (store.parent_id === id) add('sub_account', store.id, store.name, card('store', store.id))
    else if (store.secured_by === id) add('account', store.id, store.name, card('store', store.id))
  }
  for (const tx of mockFilterTxs([id])) add('operation', txId(tx), '', card('tx', txId(tx)))
  for (const row of mockPropertyLinks)
    if (row.property_id === id) add('operation', row.tx_id, '', card('tx', row.tx_id))
  for (const item of utilities)
    if (item.property_id === id || item.store_id === id)
      add(
        'utility',
        item.id,
        item.name,
        `money-upcoming?view=utilities&item=${item.id}&property=${item.property_id}`,
        item.property_id === id,
      )
  for (const automation of mockOwnAutomations(id))
    add('workflow', automation.id, automation.name, `open:workflow:${automation.id}`, true)
  for (const reminder of reminders)
    if (reminder.source?.id === id && PROPERTY_REMINDER_KINDS.includes(reminder.source.kind))
      add('reminder', reminder.id, reminder.text, `open:reminder:${reminder.id}`, true)
  for (const template of mockTemplates)
    if (template.store_id === id) add('template', template.id, template.name, 'automations')
  return links.sort((left, right) => ORDER.indexOf(left.kind) - ORDER.indexOf(right.kind))
}
