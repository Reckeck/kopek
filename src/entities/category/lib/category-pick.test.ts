import { describe, expect, it } from 'vitest'

import { offeredSelection, orderedSelection, pickCategory, pickTree } from './category-pick'
import { parseCategoryQuery, searchCategories } from './category-search'

const OPTIONS = [
  { value: 'groceries', label: 'Продукты', name: 'Продукты', group: 'daily' },
  { value: 'water', label: 'Продукты › Вода', name: 'Вода', parent: 'groceries', group: 'daily' },
  { value: 'bread', label: 'Продукты › Хлеб', name: 'Хлеб', parent: 'groceries', group: 'daily' },
  { value: 'cafe', label: 'Кафе', name: 'Кафе', group: 'daily' },
  { value: 'taxi', label: 'Такси', name: 'Такси', group: 'daily' },
  { value: 'tea', label: 'Кафе › Чай', name: 'Чай', parent: 'cafe', group: 'daily' },
]
const option = (key: string) => OPTIONS.find((entry) => entry.value === key) ?? OPTIONS[0]

describe('pickTree', () => {
  it('puts each subcategory under its parent', () => {
    const tree = pickTree(OPTIONS)
    expect(tree.map((branch) => branch.option.value)).toEqual(['groceries', 'cafe', 'taxi'])
    expect(tree[0].children.map((child) => child.value)).toEqual(['water', 'bread'])
    expect(tree[1].children.map((child) => child.value)).toEqual(['tea'])
  })

  it('keeps a child whose parent is not offered as a row of its own', () => {
    expect(pickTree([OPTIONS[1]]).map((branch) => branch.option.value)).toEqual(['water'])
  })
})

describe('pickCategory', () => {
  it('a top-level category replaces the selection and closes', () => {
    expect(pickCategory(['water', 'bread'], option('cafe'), OPTIONS)).toEqual({ selection: ['cafe'], done: true })
  })

  it('a subcategory joins the others and folds its parent and unrelated top-level ones away', () => {
    expect(pickCategory(['groceries'], option('water'), OPTIONS)).toEqual({ selection: ['water'], done: false })
    expect(pickCategory(['water', 'taxi'], option('tea'), OPTIONS)).toEqual({
      selection: ['water', 'tea'],
      done: false,
    })
  })

  it('a picked subcategory toggles off', () => {
    expect(pickCategory(['water', 'bread'], option('water'), OPTIONS)).toEqual({ selection: ['bread'], done: false })
  })
})

describe('selection order and kind', () => {
  it('reads in the picker order', () => {
    expect(orderedSelection(['bread', 'water'], OPTIONS)).toEqual(['water', 'bread'])
  })

  it('drops keys the options do not offer', () => {
    expect(offeredSelection(['water', 'salary'], OPTIONS)).toEqual(['water'])
  })
})

describe('parseCategoryQuery', () => {
  it('splits at the first colon and trims', () => {
    expect(parseCategoryQuery(' Продукты : Вода ')).toEqual({ parent: 'Продукты', name: 'Вода' })
    expect(parseCategoryQuery('вода')).toEqual({ parent: null, name: 'вода' })
    expect(parseCategoryQuery(':вода')).toEqual({ parent: null, name: 'вода' })
  })
})

describe('searchCategories', () => {
  it('a plain word matches the whole line and offers a top-level category only when the name is new', () => {
    const found = searchCategories(OPTIONS, 'вода')
    expect(found.similar.map((entry) => entry.value)).toEqual(['water'])
    expect(found.exact?.value).toBe('water')
    expect(found.createTop).toBeNull()
    expect(searchCategories(OPTIONS, 'Сок').createTop).toBe('Сок')
  })

  it('a path to an existing subcategory picks it, case-insensitive', () => {
    const found = searchCategories(OPTIONS, 'продукты:ВОДА')
    expect(found.exact?.value).toBe('water')
    expect(found.createChild).toBeNull()
    expect(found.similar[0].value).toBe('groceries')
    expect(found.createTop).toBe('ВОДА')
  })

  it('a new subcategory under an existing parent', () => {
    const found = searchCategories(OPTIONS, 'Продукты:Сок')
    expect(found.createChild).toEqual({ parent: OPTIONS[0], parentName: 'Продукты', name: 'Сок' })
    expect(found.createTop).toBe('Сок')
  })

  it('a new subcategory of a new parent', () => {
    const found = searchCategories(OPTIONS, 'Дом:Лампы')
    expect(found.createChild).toEqual({ parent: null, parentName: 'Дом', name: 'Лампы' })
  })

  it('a top-level name is not offered again', () => {
    expect(searchCategories(OPTIONS, 'Продукты:Кафе').createTop).toBeNull()
  })

  it('a parent alone lists it and its subcategories, nothing to create', () => {
    const found = searchCategories(OPTIONS, 'Продукты:')
    expect(found.similar.map((entry) => entry.value)).toEqual(['groceries', 'water', 'bread'])
    expect(found.createChild).toBeNull()
    expect(found.createTop).toBeNull()
  })
})
