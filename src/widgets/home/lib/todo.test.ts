import { describe, expect, it } from 'vitest'

import { todoEntity } from './todo'

const todo = (kind: TodayTodoKind, source_id = 'x1'): TodayTodo => ({
  kind,
  date: null,
  title: 'T',
  source_id,
  amount: null,
})

describe('todoEntity', () => {
  it('resolves what the source id points to', () => {
    expect(todoEntity(todo('reminder'))).toEqual({ kind: 'reminder', id: 'x1' })
    expect(todoEntity(todo('queued_workflow'))).toEqual({ kind: 'workflow', id: 'x1' })
    expect(todoEntity(todo('unconfirmed_run'))).toEqual({ kind: 'tx', id: 'x1' })
    for (const kind of ['pending_import', 'points_expire', 'insurance_ends', 'utility_overdue'] as const)
      expect(todoEntity(todo(kind))).toEqual({ kind: 'store', id: 'x1' })
  })

  it('leaves what cannot be resolved without an entity', () => {
    expect(todoEntity(todo('shortfall'))).toBeNull()
    expect(todoEntity(todo('rejected_run'))).toBeNull()
    expect(todoEntity(todo('reminder', ''))).toBeNull()
  })
})
