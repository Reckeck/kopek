import { describe, expect, it } from 'vitest'

import type { TxLegView } from '@/shared/lib/transactions'

import { exchangeLegs, rowLine, rowLineParts } from './row-line'

const names = {
  sideLabel: (side: AccountRef) => ('store' in side ? side.store : 'outside'),
  contactName: (id: string) => id,
}
const meta = {
  id: 'tx',
  timestamp: '2026-11-18T10:00:00Z',
  comment: 'note',
  categories: [],
  flow_id: null,
  contact_id: null,
  origin: 'manual',
}

const transfer = (from: AccountRef, to: AccountRef) =>
  ({
    transfer: {
      meta,
      from,
      to,
      asset: { symbol: 'RUB', kind: 'fiat' },
      amount: '100',
      debt: null,
      fee: null,
      price: null,
    },
  }) as unknown as Transaction

const leg = (amount: string, symbol: string): TxLegView =>
  ({
    store_id: 'tinkoff',
    asset: { symbol, kind: 'fiat' },
    amount,
    role: 'principal',
    to_store_id: null,
    price_usd: null,
  }) as unknown as TxLegView

describe('rowLine', () => {
  it('reads a move as `A → B`', () => {
    const tx = transfer({ store: 'Тинькофф' }, { store: 'Наличные' })
    expect(rowLine(tx, { kind: 'transfer', title: 'Перевод', storeId: null, lead: 'Тинькофф' }, names)).toBe(
      'Тинькофф → Наличные',
    )
  })

  it('drops the side the title already names', () => {
    const tx = transfer({ contact: { contact_id: 'Олег', account_id: null } } as unknown as AccountRef, {
      store: 'Тинькофф',
    })
    expect(rowLine(tx, { kind: 'transfer', title: 'Олег', storeId: null, lead: 'Тинькофф' }, names)).toBe('Тинькофф')
  })

  it('in a wallet reads the other side with an arrow', () => {
    const tx = transfer({ store: 'tinkoff' }, { store: 'cash' })
    expect(rowLine(tx, { kind: 'transfer', title: 'Перевод', storeId: 'tinkoff', lead: 'сегодня' }, names)).toBe(
      'сегодня · → cash',
    )
  })
})

describe('exchangeLegs', () => {
  it('shows what came in and keeps what went out for the line', () => {
    const given = leg('-45000', 'RUB')
    const received = leg('480', 'USDT')
    expect(exchangeLegs([given, received])).toEqual({ shown: [received], given })
  })

  it('keeps legs of one asset as they are', () => {
    const legs = [leg('-100', 'RUB'), leg('100', 'RUB')]
    expect(exchangeLegs(legs)).toEqual({ shown: legs, given: null })
  })
})

describe('rowLineParts', () => {
  it('keeps the accounts and contacts the line names as entities, the lead its wallet', () => {
    const tx = transfer({ store: 'tinkoff' }, { contact: { contact_id: 'oleg', account_id: null } })
    const parts = rowLineParts(tx, { kind: 'transfer', title: 'Перевод', storeId: null, lead: '' }, names)
    expect(parts).toEqual([
      [
        { text: 'tinkoff', target: { kind: 'store', id: 'tinkoff' } },
        { text: ' → ' },
        { text: 'oleg', target: { kind: 'contact', id: 'oleg' } },
      ],
    ])
    const lead = {
      kind: 'payment' as const,
      title: 'x',
      storeId: null,
      lead: 'Тинькофф',
      leadTarget: { kind: 'store' as const, id: 'tinkoff' },
    }
    const payment = {
      payment: { meta, store_id: 'tinkoff', asset: { symbol: 'RUB' }, amount: '1', fee: null, to: { raw: 'Shop' } },
    } as unknown as Transaction
    expect(rowLineParts(payment, lead, { ...names, sideLabel: () => 'Shop' })).toEqual([
      [{ text: 'Тинькофф', target: { kind: 'store', id: 'tinkoff' } }],
      [{ text: 'Shop' }],
    ])
  })
})

// Q80: an exchange's line says whom it went through: `Тинькофф → Bybit · через Bybit P2P`.
describe('an exchange through a contact', () => {
  const exchange = {
    convert: {
      meta: { ...meta, contact_id: 'Bybit P2P' },
      from: { account: { store: 'Тинькофф' }, asset: { symbol: 'RUB' }, amount: '45000' },
      to: { account: { store: 'Bybit' }, asset: { symbol: 'USDT' }, amount: '480' },
      fee: null,
      rate_override: null,
    },
  } as unknown as Transaction

  it('ends the line with «через …» when the row knows the word', () => {
    const input = { kind: 'convert' as const, title: 'Обмен на USDT', storeId: null, lead: '', via: 'через' }
    expect(rowLine(exchange, input, names)).toBe('Тинькофф → Bybit · через Bybit P2P')
    expect(rowLineParts(exchange, input, names).at(-1)).toEqual([
      { text: 'через ' },
      { text: 'Bybit P2P', target: { kind: 'contact', id: 'Bybit P2P' } },
    ])
  })

  it('says nothing more without a contact', () => {
    const plain = { convert: { ...(exchange as { convert: object }).convert, meta } } as unknown as Transaction
    const input = { kind: 'convert' as const, title: 'Обмен на USDT', storeId: null, lead: '', via: 'через' }
    expect(rowLine(plain, input, names)).toBe('Тинькофф → Bybit')
  })
})

describe('Q125: an exchange received on several wallets', () => {
  const split = {
    convert: {
      meta,
      from: { account: { store: 'Карта RUB' }, asset: { symbol: 'RUB', chain: 'fiat' }, amount: '78000', price: null },
      to: { account: { store: 'Krugthai' }, asset: { symbol: 'THB', chain: 'fiat' }, amount: '26000', price: null },
      fee: null,
      rate_override: null,
      to_parts: [
        { store_id: 'Krugthai', amount: '20000' },
        { store_id: 'Cash', amount: '6000' },
      ],
    },
  } as unknown as Transaction

  it('names every receiving wallet: `Карта RUB → Krugthai + Cash`', () => {
    expect(rowLine(split, { kind: 'convert', title: 'Обмен на THB', storeId: null, lead: '' }, names)).toBe(
      'Карта RUB → Krugthai + Cash',
    )
  })

  it('a part wallet’s own history reads where it came from', () => {
    expect(rowLine(split, { kind: 'convert', title: 'Обмен на THB', storeId: 'Cash', lead: 'сегодня' }, names)).toBe(
      'сегодня · ← Карта RUB',
    )
  })

  it('the row shows the total received', () => {
    const shown = exchangeLegs([leg('-78000', 'RUB'), leg('20000', 'THB'), leg('6000', 'THB')])
    expect(shown.shown.map((item) => item.amount)).toEqual(['26000'])
    expect(shown.given?.amount).toBe('-78000')
  })
})
