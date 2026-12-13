import { describe, expect, it } from 'vitest'

import { mockStores, newStore } from './demo'
import { mock } from './dispatch'
import { automations, reminders, utilities } from './planning/state'

const rentItem = (id: string, property: string, automation: string): UtilityItem =>
  ({
    id,
    name: id,
    active: true,
    kind: { housing: { amount: '500', due_day: 5, deposit: null, automation_id: automation } },
    currency: 'rub',
    property_id: property,
    store_id: null,
    category: 'utilities',
  }) as UtilityItem

const automation = (id: string, property: string | null) =>
  ({ id, name: id, active: true, property_id: property }) as unknown as Automation

/** The first call seeds the demo data; seed before adding records of our own. */
async function home(name: string): Promise<string> {
  await mock('list_stores')
  const store = newStore(name, 'property', '#000')
  mockStores.push(store)
  return store.id
}

describe('mock: a property’s items follow it like the core', () => {
  it('pauses only an automation no live home elsewhere uses, and restores exactly the marked items', async () => {
    const flatA = await home('PCM A')
    const flatB = await home('PCM B')
    automations.push(automation('pcm-own', flatA), automation('pcm-shared', null))
    utilities.push(rentItem('pcm-a', flatA, 'pcm-own'), rentItem('pcm-a2', flatA, 'pcm-shared'))
    utilities.push(rentItem('pcm-b', flatB, 'pcm-shared'))
    await mock('archive_store', { id: flatA, archived: true })
    const find = (id: string) => automations.find((entry) => entry.id === id)
    expect(find('pcm-own')?.active).toBe(false)
    expect(find('pcm-shared')?.active).toBe(true)
    const refused = await (async () =>
      mock('update_utility_item', { input: { id: 'pcm-a', item: rentItem('pcm-a', flatA, 'pcm-own') } }))().catch(
      (error: unknown) => error,
    )
    expect(refused).toMatchObject({ code: 'PROPERTY_ARCHIVED' })
    await mock('archive_store', { id: flatA, archived: false })
    expect(find('pcm-own')?.active).toBe(true)
    expect(utilities.find((item) => item.id === 'pcm-a')?.active).toBe(true)
  })

  it('lists the own items, automation and bill reminders as going and deletes them, undo brings them back', async () => {
    const flat = await home('PCM C')
    automations.push(automation('pcm-c-own', flat), automation('pcm-c-free', null))
    utilities.push(rentItem('pcm-c', flat, 'pcm-c-own'), rentItem('pcm-c2', flat, 'pcm-c-free'))
    reminders.push({ id: 'pcm-rem', text: 'ЖКХ', source: { kind: 'utilities', id: flat } } as unknown as Reminder)
    const links = (await mock('get_store_links', { id: flat })) as StoreLink[]
    expect(links.map((link) => [link.kind, link.id, link.goes_with])).toEqual([
      ['utility', 'pcm-c', true],
      ['utility', 'pcm-c2', true],
      ['workflow', 'pcm-c-own', true],
      ['reminder', 'pcm-rem', true],
    ])
    const token = (await mock('delete_store', { id: flat })) as string
    expect(utilities.some((item) => item.property_id === flat)).toBe(false)
    expect(automations.map((entry) => entry.id)).toContain('pcm-c-free')
    expect(automations.map((entry) => entry.id)).not.toContain('pcm-c-own')
    expect(reminders.some((reminder) => reminder.id === 'pcm-rem')).toBe(false)
    await mock('undo_store_change', { input: { token } })
    expect(utilities.some((item) => item.id === 'pcm-c')).toBe(true)
    expect(automations.map((entry) => entry.id)).toContain('pcm-c-own')
    expect(reminders.some((reminder) => reminder.id === 'pcm-rem')).toBe(true)
  })
})
