// check-ui-ignore raw-color: the test feeds hex strings to the tint helper
import { describe, expect, it } from 'vitest'

import { normalizeColor, registerStoreTreeColors, storeColor, tintStyle, treeColors } from './store-tint'

const node = (id: string, color: string, children: StoreTreeNode[] = [], parent: string | null = null) =>
  ({ store: { id, color, parent_id: parent } as Store, children }) as StoreTreeNode

describe('store tint', () => {
  it('turns a colour into the badge variable and none into the neutral look', () => {
    expect(tintStyle('#2F6FDB')).toEqual({ '--store-color': '#2f6fdb' })
    expect(tintStyle('')).toBeUndefined()
    expect(tintStyle('red')).toBeUndefined()
    expect(tintStyle(undefined)).toBeUndefined()
    expect(normalizeColor(' #ABC ')).toBe('#abc')
  })

  it('lets a sub-account without a colour wear its parent one', () => {
    const tree = [
      node('bank', '#112233', [node('card', '', [], 'bank'), node('save', '#445566', [], 'bank')]),
      node('cash', ''),
    ]
    const colors = treeColors(tree)
    expect(colors.get('card')).toBe('#112233')
    expect(colors.get('save')).toBe('#445566')
    expect(colors.has('cash')).toBe(false)
    registerStoreTreeColors(tree)
    expect(storeColor({ id: 'card', color: '', parent_id: 'bank' })).toBe('#112233')
    expect(storeColor({ id: 'new', color: '', parent_id: 'bank' })).toBe('#112233')
    expect(storeColor({ id: 'cash', color: '', parent_id: null })).toBe('')
  })
})
