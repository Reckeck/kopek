import { describe, expect, it } from 'vitest'

import { categoryLine, pageLines, personLine } from './palette-lines'

const t = (key: string, named?: Record<string, unknown>) => (named ? `${key}:${named.amount}` : key)
const format = (value: number) => `${value} $`

describe('palette lines', () => {
  it('splits a page label into its name and the section path', () => {
    expect(pageLines('Операции › Календарь')).toEqual({ title: 'Календарь', path: 'Операции' })
    expect(pageLines('A › B › C')).toEqual({ title: 'C', path: 'A › B' })
    expect(pageLines('Настройки')).toEqual({ title: 'Настройки', path: '' })
  })

  it('says who owes whom from the net of a contact summary', () => {
    expect(personLine({ receivable_base: '500', payable_base: '200' }, t, format)).toBe('palette.line.owesMe:300 $')
    expect(personLine({ receivable_base: '0', payable_base: '120' }, t, format)).toBe('palette.line.iOwe:120 $')
    expect(personLine({ receivable_base: '10', payable_base: '10' }, t, format)).toBe('palette.line.settled')
    expect(personLine(undefined, t, format)).toBe('')
  })

  it('names a category group, after the parent for a subcategory', () => {
    const parent = (key: string) => `name:${key}`
    expect(categoryLine({ group: 'daily' }, t, parent)).toBe('categoryGroup.daily')
    expect(categoryLine({ group: 'daily', parent: 'groceries' }, t, parent)).toBe(
      'name:groceries · categoryGroup.daily',
    )
    expect(categoryLine(undefined, t, parent)).toBe('')
  })
})
