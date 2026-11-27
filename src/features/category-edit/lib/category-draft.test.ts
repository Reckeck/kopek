import { describe, expect, it } from 'vitest'

import { draftOf, formOf } from './category-draft'

const groceries: Category = {
  key: 'groceries',
  name: null,
  group: 'daily',
  archived: false,
  essential: null,
  passive: null,
}

describe('category draft', () => {
  it('opens a new category empty, an existing one with its name and flags', () => {
    expect(formOf(null, '', 'income')).toEqual({ name: '', group: 'income', essential: false, passive: false })
    expect(formOf(groceries, 'Продукты', 'daily')).toEqual({
      name: 'Продукты',
      group: 'daily',
      essential: true,
      passive: false,
    })
  })

  it('keeps a built-in name that was not changed, sends a new one', () => {
    const form = formOf(groceries, 'Продукты', 'daily')
    expect(draftOf(form, groceries, 'Продукты')).toEqual({ name: null, group: 'daily', essential: null, passive: null })
    expect(draftOf({ ...form, name: ' Еда ' }, groceries, 'Продукты').name).toBe('Еда')
  })

  it('sends a flag only when it changed and only for the kind that reads it', () => {
    const form = formOf(groceries, 'Продукты', 'daily')
    expect(draftOf({ ...form, essential: false }, groceries, 'Продукты').essential).toBe(false)
    expect(draftOf({ ...form, group: 'fixed', essential: false }, groceries, 'Продукты').essential).toBeNull()
    const salary = { name: 'Подработка', group: 'income' as const, essential: false, passive: true }
    expect(draftOf(salary, null, '')).toEqual({ name: 'Подработка', group: 'income', essential: null, passive: true })
  })
})
