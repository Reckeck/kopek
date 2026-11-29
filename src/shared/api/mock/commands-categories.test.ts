import { describe, expect, it } from 'vitest'

import { mock } from './dispatch'

const refusal = async (call: () => Promise<unknown>) => {
  try {
    await call()
    return null
  } catch (error) {
    return (error as { code: string }).code
  }
}

const categories = () => mock('list_categories') as Promise<Category[]>
const find = async (key: string) => (await categories()).find((entry) => entry.key === key)

describe('mock categories with subcategories', () => {
  it('creates a subcategory one level down in its parent’s group', async () => {
    const tea = (await mock('create_category', {
      input: { name: 'Tea', group: 'daily', parent: 'groceries' },
    })) as Category
    expect(tea.parent).toBe('groceries')
    expect(
      await refusal(() => mock('create_category', { input: { name: 'Green', group: 'daily', parent: tea.key } })),
    ).toBe('CATEGORY_TOO_DEEP')
    expect(
      await refusal(() => mock('create_category', { input: { name: 'Odd', group: 'income', parent: 'groceries' } })),
    ).toBe('CATEGORY_GROUP_MISMATCH')
  })

  it('moves, and refuses to nest a parent', async () => {
    const taxi = (await mock('move_category', { input: { key: 'taxi', parent: 'transport' } })) as Category
    expect(taxi.parent).toBe('transport')
    expect(await refusal(() => mock('move_category', { input: { key: 'transport', parent: 'groceries' } }))).toBe(
      'CATEGORY_TOO_DEEP',
    )
  })

  it('needs a fate for the children before deleting a parent; lift keeps them', async () => {
    expect(await refusal(() => mock('delete_category', { key: 'transport' }))).toBe('CATEGORY_HAS_CHILDREN')
    await mock('delete_category', { key: 'transport', children: 'lift', reassignTo: 'other' })
    expect(await find('transport')).toBeUndefined()
    expect((await find('taxi'))?.parent).toBeUndefined()
  })

  it('archives a parent with its children', async () => {
    await mock('archive_category', { key: 'groceries', archived: true })
    expect((await find('water'))?.archived).toBe(true)
    expect(await refusal(() => mock('archive_category', { key: 'water', archived: false }))).toBe(
      'CATEGORY_PARENT_ARCHIVED',
    )
    await mock('archive_category', { key: 'groceries', archived: false })
    expect((await find('water'))?.archived).toBe(false)
  })

  it('deletes a used category into a target, and the removal restores it', async () => {
    const gym = (await mock('create_category', { input: { name: 'Gym', group: 'daily' } })) as Category
    const rule = (await mock('create_categorization_rule', {
      input: { pattern: 'gym', category: gym.key },
    })) as CategorizationRule

    expect(await refusal(() => mock('delete_category', { key: gym.key }))).toBe('CATEGORY_REASSIGN_REQUIRED')
    expect(await refusal(() => mock('delete_category', { key: gym.key, reassignTo: 'salary' }))).toBe(
      'CATEGORY_GROUP_MISMATCH',
    )
    expect(await refusal(() => mock('delete_category', { key: gym.key, reassignTo: gym.key }))).toBe('CATEGORY_CYCLE')

    const removal = (await mock('delete_category', { key: gym.key, reassignTo: 'other' })) as CategoryRemoval
    expect(await find(gym.key)).toBeUndefined()
    const moved = ((await mock('list_categorization_rules')) as CategorizationRule[]).find((it) => it.id === rule.id)
    expect(moved?.category).toBe('other')

    await mock('restore_category', { removal })
    expect((await find(gym.key))?.name).toBe('Gym')
    const back = ((await mock('list_categorization_rules')) as CategorizationRule[]).find((it) => it.id === rule.id)
    expect(back?.category).toBe(gym.key)
  })

  it('deletes an unused category without a target', async () => {
    const spare = (await mock('create_category', { input: { name: 'Spare', group: 'daily' } })) as Category
    await mock('delete_category', { key: spare.key })
    expect(await find(spare.key)).toBeUndefined()
  })
})

describe('mock category look', () => {
  const look = (key: string, icon?: CategoryIcon, color?: string) =>
    mock('set_category_look', { input: { key, icon, color } })

  it('sets both and clears both, as the core does', async () => {
    const set = (await look('groceries', { kind: 'emoji', value: '💧' }, 'mint')) as Category
    expect([set.icon?.value, set.color]).toEqual(['💧', 'mint'])
    expect((await find('groceries'))?.color).toBe('mint')
    const cleared = (await look('groceries')) as Category
    expect([cleared.icon, cleared.color]).toEqual([undefined, undefined])
  })

  it('refuses a value that does not fit its kind, an unknown colour and a system category', async () => {
    expect(await refusal(() => look('groceries', { kind: 'lucide', value: 'Shopping Cart' }))).toBe('INVALID_INPUT')
    expect(await refusal(() => look('groceries', { kind: 'symbol', value: 'ABC' }))).toBe('INVALID_INPUT')
    expect(await refusal(() => look('groceries', undefined, '#ff0000'))).toBe('INVALID_INPUT')
    expect(await refusal(() => look('trading', { kind: 'emoji', value: '💧' }))).toBe('INVALID_INPUT')
  })
})
