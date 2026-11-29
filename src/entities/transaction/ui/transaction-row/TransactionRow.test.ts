import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/shared/lib/phone', async () => {
  const { ref } = await import('vue')
  return { useIsPhone: () => ref(false), useCoarsePointer: () => ref(false) }
})
vi.mock('@/shared/lib/tx-context', () => ({
  useTxContext: () => ({
    storeName: (id: string) => id,
    rootOf: (id: string) => id,
    contactName: (id: string) => id,
    sideLabel: () => '',
    categoryName: (key: string) => key,
    categoriesName: (keys: string[]) => keys.join(', '),
    categoryParent: () => null,
    attachmentCount: () => 0,
  }),
}))

import { registerStoreTreeColors } from '@/shared/lib/store-tint'

import TransactionRow from './TransactionRow.vue'

const payment = (comment: string) =>
  ({
    payment: {
      meta: {
        id: 'tx-1',
        timestamp: '2026-11-01T10:00:00Z',
        comment,
        categories: [],
        flow_id: null,
        contact_id: null,
        origin: 'manual',
      },
      store_id: 'cash',
      asset: { symbol: 'RUB', kind: 'fiat' },
      amount: '100',
      to: null,
      details: { network: null, tx_hash: null },
      fee: null,
      price: null,
    },
  }) as unknown as Transaction

describe('TransactionRow', () => {
  it('keeps the line to the wallet: no note tail (board 438602)', () => {
    const wrapper = mount(TransactionRow, {
      props: { tx: payment('paid in cash'), dated: false },
      global: { stubs: { Money: true } },
    })
    expect(wrapper.find('[data-tx-line]').text()).toBe('cash')
  })

  it('puts the account colour as a dot before its name (Q96)', () => {
    const node = (id: string, color: string) =>
      ({ store: { id, color, parent_id: null }, children: [] }) as unknown as StoreTreeNode
    registerStoreTreeColors([node('cash', '#26d')])
    const wrapper = mount(TransactionRow, {
      props: { tx: payment(''), dated: false },
      global: { stubs: { Money: true } },
    })
    expect(wrapper.find('[data-tx-line] [data-store-dot]').attributes('data-store-color')).toBe('#26d')
    registerStoreTreeColors([node('cash', '')])
  })

  it('draws no dot for an account without a colour', () => {
    registerStoreTreeColors([])
    const wrapper = mount(TransactionRow, {
      props: { tx: payment(''), dated: false },
      global: { stubs: { Money: true } },
    })
    expect(wrapper.find('[data-store-dot]').exists()).toBe(false)
  })
})
