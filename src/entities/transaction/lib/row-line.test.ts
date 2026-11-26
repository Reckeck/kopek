import { describe, expect, it } from 'vitest'

import type { TxLegView } from '@/shared/lib/transactions'

import { exchangeLegs, rowLine } from './row-line'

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
