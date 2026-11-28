import { describe, expect, it } from 'vitest'

import { regularLists } from './regular-rows'

const mine = (id: string, patch: Partial<MineItem> = {}): MineItem =>
  ({
    kind: 'repeat',
    id,
    name: id,
    active: true,
    next_at: '2026-11-22T09:00:00Z',
    amount: '-900',
    asset: null,
    from_store: 's1',
    to_store: null,
    asks: false,
    notifies: false,
    condition: null,
    currency: 'RUB',
    description: '',
    ...patch,
  }) as MineItem

const repeat = (id: string, category: string, patch: Partial<Automation> = {}): Automation =>
  ({
    id,
    schedule: { monthly: { day: 22 } },
    amount_mode: 'fixed',
    template: { payment: { meta: { categories: [category] } } },
    ...patch,
  }) as unknown as Automation

describe('regular lists', () => {
  const items = [
    mine('net', { asks: true }),
    mine('yandex', { amount: '-399', next_at: '2026-11-12T09:00:00Z' }),
    mine('icloud', { amount: '-199', next_at: '2026-12-03T09:00:00Z' }),
    mine('salary', { amount: '150000', from_store: null, to_store: 's1', next_at: '2026-12-05T09:00:00Z' }),
    mine('bybit', { amount: '15000', to_store: 's2', next_at: '2026-11-25T09:00:00Z' }),
    mine('off', { active: false }),
    mine('note', { kind: 'reminder', notifies: true }),
  ]
  const automations = [
    repeat('net', 'internet'),
    repeat('yandex', 'subscriptions'),
    repeat('icloud', 'subscriptions'),
    repeat('salary', 'salary'),
    repeat('bybit', '', { amount_mode: 'varies' }),
  ]
  const lists = regularLists(items, automations)

  it('puts the subscriptions apart and sums their month', () => {
    expect(lists.subscriptions.map((row) => row.item.id)).toEqual(['yandex', 'icloud'])
    expect(lists.subscriptionsMonthly).toBe(598)
  })

  it('keeps the switched-on repeats by their next date, without reminders', () => {
    expect(lists.regular.map((row) => row.item.id)).toEqual(['net', 'bybit', 'salary'])
  })

  it('names how each books and colours the sum by its flow', () => {
    const [net, bybit, salary] = lists.regular
    expect([net.mode, bybit.mode, salary.mode]).toEqual(['asks', 'varies', 'self'])
    expect([net.flow, bybit.flow, salary.flow]).toEqual(['expense', undefined, 'income'])
    expect(bybit.estimated).toBe(true)
  })

  // Q76: the row of a salary says who pays it («от ООО Ромашка»): the contact of the repeat's template.
  it('carries the contact of the template, none without one', () => {
    const paid = repeat('salary', 'salary', {
      template: { topup: { meta: { categories: ['salary'], contact_id: 'romashka' } } },
    } as never)
    const [row] = regularLists([mine('salary', { amount: '150000', to_store: 's1' })], [paid]).regular
    expect(row.contactId).toBe('romashka')
    expect(lists.regular[0].contactId).toBeNull()
  })
})
