import { describe, expect, it } from 'vitest'

import { categoriesText, categoryOptions } from './categories'

const t = (key: string) => key
const category = (key: string, name: string, parent?: string, group: CategoryGroup = 'daily'): Category => ({
  key,
  name,
  group,
  archived: false,
  essential: null,
  passive: null,
  parent,
})
const list = [
  category('water', 'Вода', 'groceries'),
  category('groceries', 'Продукты'),
  category('cafe', 'Кафе'),
  category('bread', 'Хлеб', 'groceries'),
  category('taxi', 'Такси', 'transport'),
  category('transport', 'Транспорт'),
]

describe('categoryOptions', () => {
  it('puts each subcategory right after its parent and names the parent in its label', () => {
    const options = categoryOptions(list, t, ['daily'])
    expect(options.map((option) => option.value)).toEqual(['groceries', 'water', 'bread', 'cafe', 'transport', 'taxi'])
    expect(options[1]).toMatchObject({ label: 'Продукты › Вода', name: 'Вода', parent: 'groceries' })
    expect(options[0].parent).toBeUndefined()
  })
})

describe('categoriesText', () => {
  it('joins subcategories of one parent behind it', () => {
    expect(categoriesText(['water', 'bread'], list, t)).toBe('Продукты › Вода, Хлеб')
  })
  it('separates parents and keeps a plain category as it is', () => {
    expect(categoriesText(['water', 'taxi'], list, t)).toBe('Продукты › Вода · Транспорт › Такси')
    expect(categoriesText(['cafe'], list, t)).toBe('Кафе')
  })
})
