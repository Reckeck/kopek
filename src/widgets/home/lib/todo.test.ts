import { describe, expect, it } from 'vitest'

import { todoEntity } from './todo'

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
