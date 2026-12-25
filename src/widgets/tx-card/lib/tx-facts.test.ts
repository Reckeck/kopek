import { describe, expect, it } from 'vitest'

import { txFacts } from './tx-facts'

const NAMES = {
  storeName: (id: string) => ({ card: 'Тинькофф › Карта', cash: 'Наличные' })[id] ?? id,
  contactName: (id: string) => ({ oleg: 'Олег' })[id] ?? id,
  categoriesName: (keys: readonly string[]) => keys.map((key) => ({ taxi: 'Такси' })[key] ?? key).join(', '),
  sideLabel: (side: AccountRef) => ('raw' in side ? side.raw : ''),
}
const meta = (extra: Partial<TxMeta> = {}) =>
  ({
    id: 't',
    timestamp: '2026-11-17T19:14:00Z',
    comment: '',
    categories: [],
    flow_id: null,
    contact_id: null,
    origin: 'manual',
    ...extra,
  }) as TxMeta
const RUB = { symbol: 'RUB' } as AssetRef

describe('txFacts', () => {
  it('a spending: account, category, payee, note — in the board’s order (438825)', () => {
    const tx = {
      payment: {
        meta: meta({ categories: ['taxi'], comment: 'Домой из аэропорта' }),
        store_id: 'card',
        asset: RUB,
        amount: '890',
        fee: null,
        to: { raw: 'Яндекс Go' },
      },
    } as unknown as Transaction
    expect(txFacts(tx, NAMES)).toEqual([
      {
        key: 'account',
        value: 'Тинькофф · Карта',
        links: [{ target: { kind: 'store', id: 'card' }, label: 'Тинькофф · Карта' }],
      },
      { key: 'category', value: 'Такси', links: [{ target: { kind: 'category', id: 'taxi' }, label: 'Такси' }] },
      { key: 'payee', value: 'Яндекс Go' },
      { key: 'note', value: 'Домой из аэропорта' },
    ])
  })

  it('a note that repeats the payee is not shown twice', () => {
    const tx = {
      payment: {
        meta: meta({ comment: 'Яндекс Go' }),
        store_id: 'card',
        asset: RUB,
        amount: '1',
        fee: null,
        to: { raw: 'Яндекс Go' },
      },
    } as unknown as Transaction
    expect(txFacts(tx, NAMES).map((fact) => fact.key)).toEqual(['account', 'payee'])
  })

  it('a note that differs from the payee only by spacing, case or end punctuation is not shown twice', () => {
    const tx = {
      payment: {
        meta: meta({ comment: '  яндекс   go. ' }),
        store_id: 'card',
        asset: RUB,
        amount: '1',
        fee: null,
        to: { raw: 'Яндекс Go' },
      },
    } as unknown as Transaction
    expect(txFacts(tx, NAMES).map((fact) => fact.key)).toEqual(['account', 'payee'])
  })

  it('leaves out the rows without a value; a payee may be the contact', () => {
    const tx = {
      payment: { meta: meta({ contact_id: 'oleg' }), store_id: 'cash', asset: RUB, amount: '1', fee: null, to: null },
    } as unknown as Transaction
    expect(txFacts(tx, NAMES)).toEqual([
      { key: 'account', value: 'Наличные', links: [{ target: { kind: 'store', id: 'cash' }, label: 'Наличные' }] },
      { key: 'payee', value: 'Олег', links: [{ target: { kind: 'contact', id: 'oleg' }, label: 'Олег' }] },
    ])
  })

  it('an income names who paid', () => {
    const tx = {
      topup: { meta: meta(), store_id: 'card', asset: RUB, amount: '1', fee: null, from: { raw: 'ООО «Рассвет»' } },
    } as unknown as Transaction
    expect(txFacts(tx, NAMES)).toEqual([
      {
        key: 'account',
        value: 'Тинькофф · Карта',
        links: [{ target: { kind: 'store', id: 'card' }, label: 'Тинькофф · Карта' }],
      },
      { key: 'payer', value: 'ООО «Рассвет»' },
    ])
  })

  it('a move names both ends', () => {
    const tx = {
      transfer: {
        meta: meta(),
        from: { store: 'card' },
        to: { contact: { contact_id: 'oleg', account_id: null } },
        asset: RUB,
        amount: '1',
        fee: null,
      },
    } as unknown as Transaction
    expect(txFacts(tx, NAMES)).toEqual([
      {
        key: 'from',
        value: 'Тинькофф · Карта',
        links: [{ target: { kind: 'store', id: 'card' }, label: 'Тинькофф · Карта' }],
      },
      { key: 'to', value: 'Олег', links: [{ target: { kind: 'contact', id: 'oleg' }, label: 'Олег' }] },
    ])
  })

  it('links each category of a split one by one', () => {
    const tx = {
      payment: {
        meta: meta({ categories: ['taxi', 'food'] }),
        store_id: 'cash',
        asset: RUB,
        amount: '1',
        fee: null,
        to: null,
      },
    } as unknown as Transaction
    const category = txFacts(tx, NAMES).find((fact) => fact.key === 'category')
    expect(category?.value).toBe('Такси, food')
    expect(category?.links?.map((link) => link.target.id)).toEqual(['taxi', 'food'])
  })

  // Q80: the contact of an exchange is whom it went through: «Через кого  Bybit P2P».
  it('an exchange names both wallets and whom it went through', () => {
    const tx = {
      convert: {
        meta: meta({ contact_id: 'oleg' }),
        from: { account: { store: 'card' }, asset: RUB, amount: '45000' },
        to: { account: { store: 'cash' }, asset: { symbol: 'USDT' }, amount: '480' },
        fee: null,
        rate_override: null,
      },
    } as unknown as Transaction
    expect(txFacts(tx, NAMES).map((fact) => [fact.key, fact.value])).toEqual([
      ['from', 'Тинькофф · Карта'],
      ['to', 'Наличные'],
      ['via', 'Олег'],
    ])
  })
})
