import { describe, expect, it } from 'vitest'

import { mergeTargets } from './merge-targets'

const t = (key: string, named?: Record<string, unknown>) => (named ? `${key}:${JSON.stringify(named)}` : key)
const rub = { symbol: 'RUB', name: 'RUB', kind: 'fiat' } as unknown as AssetRef

function node(id: string, path: string[], extra: Partial<Store> = {}, children: StoreTreeNode[] = []): StoreTreeNode {
  return {
    store: {
      id,
      name: path.at(-1),
      kind: 'bank',
      purpose: 'everyday',
      binding: 'any',
      archived: false,
      ...extra,
    } as Store,
    depth: path.length - 1,
    path,
    own_usd: '1',
    own_base: '100',
    subtree_usd: '9',
    subtree_base: '900',
    own_tx_count: 0,
    can_add_child: true,
    children,
    top_assets: [],
    balances: [{ asset: rub, quantity: '100' } as unknown as AssetBalance],
  } as unknown as StoreTreeNode
}

const card = node('card', ['T-Bank', 'Card RUB'], { parent_id: 'bank', binding: { asset: rub } })
const pillow = node('pillow', ['T-Bank', 'Pillow'], { parent_id: 'bank', purpose: 'savings' })
const roots = [
  node('cash', ['Cash'], { kind: 'cash' }),
  node('usd', ['Dollars'], { binding: { asset: { ...rub, symbol: 'USD' } } }),
  node('btc', ['Ledger'], { kind: 'crypto' }),
  node('old', ['Old'], { archived: true }),
  node('bank', ['T-Bank'], {}, [card, pillow]),
]

describe('mergeTargets', () => {
  it('leaves a parent without money of its own out, so the tree draws it as a heading', () => {
    const groupOnly = [node('bank', ['T-Bank'], { group_only: true }, [card, pillow])]
    expect(mergeTargets(groupOnly, 'card', 'rub', t).nodes.map((item) => item.store.id)).toEqual(['card', 'pillow'])
  })

  const merge = mergeTargets(roots, 'card', 'rub', t)

  it("puts the source's bank first, once, with every sub-account under it", () => {
    expect(merge.nodes.map((item) => item.store.id)).toEqual(['bank', 'card', 'pillow', 'cash', 'usd', 'btc', 'old'])
  })

  it("marks the bank's line as the money on the bank itself, with its own balance, not the subtree", () => {
    expect(merge.marks.bank.note).toBe('accountSettings.change.mergeOwnBank')
    expect(merge.marks.bank.disabled).toBeUndefined()
    expect(merge.marks.bank.balance).toContain('100')
    expect(merge.marks.bank.balance).not.toContain('900')
  })

  it('keeps the source in place, disabled as this account', () => {
    expect(merge.marks.card.disabled).toBe('accountSettings.change.mergeSelf')
  })

  it('disables what cannot take the operations, with the reason', () => {
    expect(merge.marks.usd.disabled).toBe('accountSettings.change.mergeCurrency:{"currency":"USD"}')
    expect(merge.marks.btc.disabled).toBe('accountSettings.change.mergeCrypto')
    expect(merge.marks.old.disabled).toBe('accountSettings.change.mergeArchived')
    expect(merge.marks.cash.disabled).toBeUndefined()
    expect(merge.marks.pillow.disabled).toBeUndefined()
  })
})
