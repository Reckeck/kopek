import { describe, expect, it } from 'vitest'

import { agendaPayment, overdueBill } from './next-payment'
import { todoEntity, todoRoute } from './todo'

const todo = (kind: TodayTodoKind, source_kind?: EntityKind, source_id = 'x1'): TodayTodo => ({
  kind,
  date: null,
  title: 'T',
  source_id,
  source_kind,
  amount: null,
})

describe('todoEntity', () => {
  it('opens what the core says the source is', () => {
    expect(todoEntity(todo('reminder', 'reminder'))).toEqual({ kind: 'reminder', id: 'x1' })
    expect(todoEntity(todo('shortfall', 'automation'))).toEqual({ kind: 'automation', id: 'x1' })
    expect(todoEntity(todo('rejected_run', 'automation'))).toEqual({ kind: 'automation', id: 'x1' })
    expect(todoEntity(todo('shortfall', 'contact'))).toEqual({ kind: 'contact', id: 'x1' })
    expect(todoEntity(todo('pending_import', 'store'))).toEqual({ kind: 'store', id: 'x1' })
  })

  it('leaves a row without a source kind or id without an entity', () => {
    expect(todoEntity(todo('shortfall'))).toBeNull()
    expect(todoEntity(todo('rejected_run'))).toBeNull()
    expect(todoEntity(todo('reminder', 'reminder', ''))).toBeNull()
  })
})

describe('todoRoute', () => {
  it('opens the overdue bill sheet of its home and month', () => {
    const bill = { ...todo('utility_overdue', 'store', 'home1'), date: '2026-12-10' }
    expect(todoRoute(bill)).toEqual({
      name: 'money-upcoming',
      query: { view: 'utilities', property: 'home1', bill: '2026-12' },
    })
  })

  it('falls back to the bills list without a home or a date', () => {
    expect(todoRoute(todo('utility_overdue', 'store'))).toEqual({
      name: 'money-upcoming',
      query: { view: 'utilities' },
    })
  })
})

describe('next payment', () => {
  const echo = (key: string, values: Record<string, unknown>) => `${key}:${values.name}`

  it('an overdue bill leads to its sheet, its sum positive', () => {
    const bill = { ...todo('utility_overdue', 'store', 'home1'), date: '2026-12-10', title: 'Flat', amount: '-512.4' }
    expect(overdueBill(bill, 'USD', echo)).toMatchObject({
      title: 'home.tasks.todo.utility_overdue:Flat',
      date: '2026-12-10',
      amount: 512.4,
      currency: 'USD',
      overdue: true,
      to: { name: 'money-upcoming', query: { property: 'home1', bill: '2026-12' } },
    })
  })

  it('an agenda row keeps its own link and an unknown sum stays unknown', () => {
    const item = { title: 'Rent', date: '2026-12-22', amount: null, asset: null } as unknown as UpcomingItem
    expect(agendaPayment(item)).toMatchObject({ amount: null, overdue: false, item, to: null })
  })
})
