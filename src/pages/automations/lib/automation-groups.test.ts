import { describe, expect, it } from 'vitest'

import { groupAutomations, groupOf } from './automation-groups'

const item = (patch: Partial<MineItem>): MineItem => ({
  kind: 'scheme',
  id: 'id',
  name: 'name',
  active: true,
  next_at: null,
  amount: null,
  asset: null,
  from_store: null,
  to_store: null,
  asks: false,
  notifies: false,
  condition: null,
  currency: null,
  description: '',
  ...patch,
})
const none = new Set<string>()

describe('automation groups', () => {
  it('puts a repeat and a scheduled scheme under money', () => {
    expect(groupOf(item({ kind: 'repeat' }), none)).toBe('money')
    expect(groupOf(item({ next_at: '2026-12-01T00:00:00Z' }), none)).toBe('money')
  })

  it('puts a scheme without a next run under events', () => {
    expect(groupOf(item({}), none)).toBe('event')
  })

  it('puts reminders, alerts and notify-only schemes together', () => {
    expect(groupOf(item({ kind: 'reminder' }), none)).toBe('notify')
    expect(groupOf(item({ kind: 'alert' }), none)).toBe('notify')
    expect(groupOf(item({ notifies: true, next_at: '2026-12-01T00:00:00Z' }), none)).toBe('notify')
  })

  it('puts a hand-built scheme under advanced whatever it does', () => {
    expect(groupOf(item({ id: 'hand', next_at: '2026-12-01T00:00:00Z' }), new Set(['hand']))).toBe('advanced')
  })

  it('keeps the order and hides empty groups', () => {
    const rows = [item({ id: 'a', kind: 'alert' }), item({ id: 'r', kind: 'repeat' })].map((entry) => ({ item: entry }))
    expect(groupAutomations(rows, none).map((group) => [group.id, group.rows.map((row) => row.item.id)])).toEqual([
      ['money', ['r']],
      ['notify', ['a']],
    ])
  })

  it('never drops an item: the owner’s shapes (29.11) each land in exactly one group', () => {
    const rule = item({
      id: 'rule',
      name: 'По расписанию → Записать расход',
      next_at: '2026-12-21T09:00:00Z',
      amount: '-99',
      asks: true,
      stores: ['card'],
    })
    const idle = item({ id: 'idle', name: 'Заплати себе первым', active: false })
    const salary = item({ id: 'salary', kind: 'repeat', next_at: '2026-12-05T09:00:00Z', amount: '150000' })
    const tax = item({ id: 'tax', kind: 'reminder', notifies: true })
    const rows = [rule, idle, salary, tax].map((entry) => ({ item: entry }))
    const groups = groupAutomations(rows, none)
    expect(groups.flatMap((group) => group.rows.map((row) => row.item.id)).sort()).toEqual([
      'idle',
      'rule',
      'salary',
      'tax',
    ])
    expect(groups.find((group) => group.id === 'money')?.rows.map((row) => row.item.id)).toEqual(['rule', 'salary'])
    expect(
      groupAutomations(rows, new Set(['idle']))
        .find((group) => group.id === 'advanced')
        ?.rows.map((row) => row.item.id),
    ).toEqual(['idle'])
  })
})
