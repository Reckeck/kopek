import { describe, expect, it } from 'vitest'

import { mockBindingAdmits, mockCheckTransaction } from './core-rules'
import { mock } from './dispatch'
import { mockStores } from './demo'
import { mockTransactionFrom } from './ledger'

const RUB: AssetIdent = { symbol: 'RUB', name: 'Рубль', coingecko_id: null, chain: 'fiat', contract: null }
const details: KindDetails = { cash_breakdown: null, unit_price: null, network: null, tx_hash: null }

function common(categories: string[], timestamp = new Date().toISOString()): TxCommonInput {
  return {
    timestamp,
    comment: '',
    categories,
    flow_id: null,
    contact_id: null,
    price_usd: null,
    fx_override: null,
    price: null,
    price_currency: null,
  }
}

const spend = (
  storeId: string,
  asset: AssetIdent,
  categories = ['groceries'],
  timestamp?: string,
): TransactionInput => ({
  type: 'payment',
  common: common(categories, timestamp),
  store_id: storeId,
  asset,
  amount: '10',
  fee: null,
  to: null,
  details,
})

const refusal = (input: TransactionInput) => {
  try {
    mockCheckTransaction(mockTransactionFrom(input, () => 1))
    return null
  } catch (error) {
    return error as { code: string; message: string }
  }
}

describe('Q63: the mock refuses what the core refuses', () => {
  const bank = () => mockStores.find((store) => store.name === 'Тинькофф') as Store
  const card = () => mockStores.find((store) => store.name === 'Карта RUB') as Store

  it('a chainless currency on a bank account: «cash and bank accounts hold only fiat»', async () => {
    await mock('list_stores')
    expect(refusal(spend(bank().id, { ...RUB, chain: null }))).toEqual({
      code: 'INVALID_INPUT',
      message: 'cash and bank accounts hold only fiat',
    })
    expect(refusal(spend(bank().id, RUB))).toBeNull()
  })

  it('a card bound to roubles takes only roubles (V15)', async () => {
    await mock('list_stores')
    expect(card().binding).toEqual({ asset: expect.objectContaining({ symbol: 'RUB', chain: 'fiat' }) })
    const usd = { ...RUB, symbol: 'USD', name: 'US Dollar' }
    expect(refusal(spend(card().id, usd))?.code).toBe('BINDING_MISMATCH')
  })

  it('an unknown category and a date too far ahead are refused, an income category does not fit a spend', async () => {
    await mock('list_stores')
    expect(refusal(spend(bank().id, RUB, ['nope']))?.message).toBe('unknown category nope')
    expect(refusal(spend(bank().id, RUB, ['salary']))?.message).toBe('category salary does not fit a payment')
    const later = new Date(Date.now() + 3 * 86_400_000).toISOString()
    expect(refusal(spend(bank().id, RUB, ['groceries'], later))?.message).toBe('the date is too far in the future')
  })

  it('a group-only parent takes no operation (V17)', async () => {
    await mock('list_stores')
    const parent = bank()
    parent.group_only = true
    try {
      expect(refusal(spend(parent.id, RUB))?.code).toBe('STORE_GROUP_ONLY')
    } finally {
      parent.group_only = false
    }
  })

  it('a wallet the crypto module reads takes no hand-made operation (V16)', async () => {
    await mock('list_stores')
    const followed = bank()
    followed.crypto_account_id = 'cacc-1'
    try {
      expect(refusal(spend(followed.id, RUB))?.code).toBe('STORE_READ_BY_CRYPTO')
    } finally {
      followed.crypto_account_id = undefined
    }
  })

  it('binding: a market account takes coins, not contracts, unless it is futures', () => {
    const perp = { symbol: 'BTCUSDT', name: 'BTC', coingecko_id: null, chain: null, contract: 'perp:bybit', quote: 'X' }
    expect(mockBindingAdmits({ market: 'spot' }, perp)).toBe(false)
    expect(mockBindingAdmits({ market: 'futures' }, perp)).toBe(true)
    expect(mockBindingAdmits('any', perp)).toBe(true)
  })

  it('a sub-account other than a market one needs a binding (BINDING_REQUIRED)', async () => {
    const input = {
      name: 'Без привязки',
      kind: 'bank',
      color: '',
      note: '',
      parent_id: bank().id,
      sub_type: 'card',
      binding: null,
    }
    const made = (async () => mock('create_store', { input }))()
    await expect(made).rejects.toMatchObject({ code: 'BINDING_REQUIRED' })
  })
})
