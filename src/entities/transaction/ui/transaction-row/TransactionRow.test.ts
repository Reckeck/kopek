import { VueQueryPlugin } from '@tanstack/vue-query'
import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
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

  it('reads an exchange as both sides on the right and only the route in the line (T7)', () => {
    const exchange = {
      convert: {
        meta: {
          id: 'tx-2',
          timestamp: '2026-11-01T10:00:00Z',
          comment: '',
          categories: [],
          flow_id: null,
          contact_id: null,
          origin: 'manual',
        },
        from: { account: { store: 'tinkoff' }, asset: { symbol: 'RUB', kind: 'fiat' }, amount: '60000' },
        to: { account: { store: 'bybit' }, asset: { symbol: 'USDT', kind: 'crypto' }, amount: '640' },
        fee: null,
        rate_override: null,
      },
    } as unknown as Transaction
    const wrapper = mount(TransactionRow, {
      props: { tx: exchange, dated: false },
      global: { plugins: [createPinia(), VueQueryPlugin] },
    })
    const side = (selector: string) => wrapper.find(selector).text().replace(/\s+/g, ' ').trim()
    expect(side('[data-tx-given]')).toMatch(/^[−-]60[\s,.]?000\s?\S+$/)
    expect(side('[data-tx-got]')).toMatch(/^\+640\s?USDT$/)
    expect(wrapper.find('[data-tx-line]').text()).toBe('→')
    expect(wrapper.find('[data-tx-line]').text()).not.toContain('60')
  })
})
