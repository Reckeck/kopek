import { describe, expect, it } from 'vitest'

import { txRepeatRequest } from '@/features/transaction-create'

import { similarExchange } from './similar-exchange'

const RUB = { chain: 'fiat', symbol: 'RUB', contract: null }
const THB = { chain: 'fiat', symbol: 'THB', contract: null }

function exchange(id: string, toStore: string, gave: string, contactId: string | null = null): Transaction {
  return {
    convert: {
      meta: {
        id,
        timestamp: '2026-10-29T10:00:00Z',
        comment: '',
        categories: [],
        contact_id: contactId,
        origin: 'manual',
      },
      from: { account: { store: 'tbank-rub' }, asset: RUB, amount: gave, price: null },
      to: { account: { store: toStore }, asset: THB, amount: '26000', price: null },
      fee: null,
      rate_override: null,
    },
  } as unknown as Transaction
}

describe('similarExchange (Q124)', () => {
  it('a «Повторить» of an exchange saved on another wallet, through someone, for another sum is found before the save', () => {
    const stored = exchange('krungthai', 'krungthai', '69160')
    const repeat = txRepeatRequest(stored)
    // «Повторить» keeps the exchange's own date (owner 29.11): the copy lands on the same day as the original.
    expect(repeat).toMatchObject({
      repeat: true,
      timestamp: '2026-10-29T10:00:00Z',
      storeId: 'tbank-rub',
      toAmount: '26000',
    })
    expect(repeat?.edit).toBeUndefined()
    const draft = { storeId: repeat?.storeId ?? '', toAmount: repeat?.toAmount ?? '', toSymbol: 'THB', exceptId: null }
    expect(similarExchange(draft, [stored])).toBe(stored)
  })

  it('reads the form’s comma and spaces, and any case of the currency', () => {
    const stored = exchange('a', 'cash', '69260')
    expect(
      similarExchange({ storeId: 'tbank-rub', toAmount: '26 000,00', toSymbol: 'thb', exceptId: null }, [stored]),
    ).toBe(stored)
  })

  it('an edit is not its own look-alike', () => {
    const stored = exchange('a', 'cash', '69260', 'igor')
    expect(
      similarExchange({ storeId: 'tbank-rub', toAmount: '26000', toSymbol: 'THB', exceptId: 'a' }, [stored]),
    ).toBeNull()
  })

  it('another source, another sum got, another currency or no sum yet is not similar', () => {
    const stored = exchange('a', 'cash', '69260')
    const draft = { storeId: 'tbank-rub', toAmount: '26000', toSymbol: 'THB', exceptId: null }
    expect(similarExchange({ ...draft, storeId: 'alfa' }, [stored])).toBeNull()
    expect(similarExchange({ ...draft, toAmount: '25000' }, [stored])).toBeNull()
    expect(similarExchange({ ...draft, toSymbol: 'USD' }, [stored])).toBeNull()
    expect(similarExchange({ ...draft, toAmount: '' }, [stored])).toBeNull()
  })
})
