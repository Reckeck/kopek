/** A property's rent and utility items follow it, as `household::utilities::property_cascade`. */

import { mockStores, mockTransactions } from './demo'
import { automations, readings, reminders, utilities } from './planning/state'

/** The reminder kinds the app keeps for a property's bills and tax: they go with the property. */
export const PROPERTY_REMINDER_KINDS: ReminderSourceKind[] = ['utilities', 'meter_readings', 'property_tax']

const automationOf = (item: UtilityItem) => ('housing' in item.kind ? (item.kind.housing.automation_id ?? null) : null)
const archived = (id: string) => mockStores.some((store) => store.id === id && store.archived)
const live = (item: UtilityItem) => item.active && !archived(item.property_id)

/** Archive: the live items go off with the property's mark, and a rent automation no live home elsewhere uses
 * pauses; restore: exactly the marked ones come back, with the automations paused with them. */
export function mockArchivePropertyItems(ids: readonly string[], archive: boolean): void {
  const usedElsewhere = (automation: string) =>
    utilities.some((item) => !ids.includes(item.property_id) && live(item) && automationOf(item) === automation)
  for (const item of utilities) {
    if (!ids.includes(item.property_id)) continue
    const automation = automations.find((entry) => entry.id === automationOf(item))
    if (archive && item.active) {
      const pause = Boolean(automation?.active) && !usedElsewhere(automation?.id ?? '')
      if (pause && automation) automation.active = false
      item.active = false
      item.archived_with_property = { automation_paused: pause }
    } else if (!archive && item.archived_with_property) {
      if (item.archived_with_property.automation_paused && automation) automation.active = true
      item.active = true
      delete item.archived_with_property
    }
  }
}

/** The rent automations that are the property's own: named by its items only and made for it. */
export function mockOwnAutomations(id: string): Automation[] {
  const named = new Set(utilities.filter((item) => item.property_id === id).map(automationOf))
  return automations.filter(
    (automation) =>
      named.has(automation.id) &&
      automation.property_id === id &&
      !utilities.some((item) => item.property_id !== id && automationOf(item) === automation.id),
  )
}

/** Delete: the items, their readings, the bill reminders and the own rent automations go; a payment made for an
 * item stays without the link. */
export function mockForgetPropertyItems(id: string): void {
  const own = new Set(mockOwnAutomations(id).map((automation) => automation.id))
  const gone = new Set(utilities.filter((item) => item.property_id === id).map((item) => item.id))
  utilities.splice(0, utilities.length, ...utilities.filter((item) => !gone.has(item.id)))
  readings.splice(0, readings.length, ...readings.filter((reading) => !gone.has(reading.item_id)))
  reminders.splice(
    0,
    reminders.length,
    ...reminders.filter((reminder) => !reminder.source || (reminder.source.id !== id && !gone.has(reminder.source.id))),
  )
  automations.splice(0, automations.length, ...automations.filter((automation) => !own.has(automation.id)))
  for (const tx of mockTransactions)
    if ('payment' in tx && gone.has(tx.payment.meta.utility_item_id ?? '')) tx.payment.meta.utility_item_id = undefined
}

/** As `check_utility`: an item is switched on only for a live home. */
export function mockRefuseOnInArchive(input: { active: boolean; property_id: string }): void {
  if (input.active && archived(input.property_id))
    throw { code: 'PROPERTY_ARCHIVED', message: 'restore the property from the archive first' }
}
