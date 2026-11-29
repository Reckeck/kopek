/**
 * Sub-accounts for the demo: a bank's card and savings, an exchange's funding and earn accounts. Cash stays one wallet
 * with money in several currencies: roubles beside its dollars, and euros spent to zero (its «Архив» row).
 */

import { mockTransactionFrom } from './ledger'
import { mockStores, mockTransactions, newStore, priceOf } from './demo'
import { mockSubAccountBinding } from './store-defaults'
import { STRESS_DETAILS } from './demo-year'

type Coin = { symbol: string; name: string; chain: Chain | null }
const RUB: Coin = { symbol: 'RUB', name: 'Рубль', chain: 'fiat' }
const EUR: Coin = { symbol: 'EUR', name: 'Euro', chain: 'fiat' }
const USDT: Coin = { symbol: 'USDT', name: 'Tether', chain: null }

const DAY = 86_400_000

function common(daysAgo: number, comment: string, category: string): TxCommonInput {
  return {
    timestamp: new Date(Date.now() - daysAgo * DAY).toISOString(),
    comment,
    categories: [category],
    flow_id: null,
    contact_id: null,
    price_usd: null,
    fx_override: null,
    price: null,
    price_currency: null,
  }
}

const asset = (coin: Coin): AssetIdent => ({
  symbol: coin.symbol,
  name: coin.name,
  coingecko_id: null,
  chain: coin.chain,
  contract: null,
})

function topup(storeId: string, coin: Coin, amount: string, comment: string, daysAgo = 40): Transaction {
  const input: TransactionInput = {
    type: 'topup',
    common: common(daysAgo, comment, 'transfer'),
    store_id: storeId,
    asset: asset(coin),
    amount,
    fee: null,
    from: null,
    details: STRESS_DETAILS,
  }
  return mockTransactionFrom(input, priceOf)
}

function payment(storeId: string, coin: Coin, amount: string, comment: string, daysAgo: number): Transaction {
  const input: TransactionInput = {
    type: 'payment',
    common: common(daysAgo, comment, 'travel'),
    store_id: storeId,
    asset: asset(coin),
    amount,
    fee: null,
    to: { raw: comment },
    details: STRESS_DETAILS,
  }
  return mockTransactionFrom(input, priceOf)
}

function child(parent: Store, name: string, subType: SubType, coin: Coin, amount: string) {
  const store: Store = {
    // A new sub-account has no colour of its own (the form creates it so).
    ...newStore(name, parent.kind, '', parent.id),
    sub_type: subType,
    // Like the core: a market account is bound to its market, a card or a savings account to its currency.
    binding: mockSubAccountBinding(
      subType,
      coin.chain === 'fiat' ? { asset: { ...asset(coin), quote: coin.symbol } } : null,
    ),
    exchange: null,
  }
  mockStores.push(store)
  mockTransactions.push(topup(store.id, coin, amount, name))
}

/** The bank gets «Карта RUB» and «Накопительный», the exchange its funding and earn accounts, cash its roubles and euros. */
export function seedSubAccounts() {
  const bank = mockStores.find((store) => store.name === 'Тинькофф')
  if (bank) {
    child(bank, 'Карта RUB', 'card', RUB, '52000')
    child(bank, 'Накопительный', 'savings', RUB, '5000')
  }
  const cash = mockStores.find((store) => store.kind === 'cash' && !store.parent_id)
  if (cash) {
    mockTransactions.push(topup(cash.id, RUB, '12000', 'Снял с карты'))
    mockTransactions.push(topup(cash.id, EUR, '200', 'Обмен в отпуск', 70))
    mockTransactions.push(payment(cash.id, EUR, '200', 'Отпуск', 60))
  }
  const bybit = mockStores.find((store) => store.kind === 'exchange' && !store.parent_id)
  if (bybit) {
    child(bybit, 'Финансовый счёт', 'funding', USDT, '500')
    child(bybit, 'Инвестиционные продукты', 'earn', USDT, '120')
  }
}
