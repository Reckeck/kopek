/** Fills the mock once, as the scenario (`?mock=`) asks: see scenario.ts. */

import { mockCategories, mockTransactionFrom } from './ledger'
import { demoTransactions, mockStores, mockTransactions, newStore, priceOf } from './demo'
import { STRESS_DETAILS, STRESS_NO_RATE, STRESS_STORE_NAME, yearInputs } from './demo-year'
import { seedScenarios } from './planning/calc-seed'
import { seedGoal } from './planning/goal-seed'
import { seedMine } from './planning/mine-seed'
import { seedSalaryAutomation } from './planning/salary-seed'
import { mockScenario } from './scenario'
import { seedLoyalty } from './loyalty-seed'
import { seedSharedEvents } from './shared-events/state'
import { seedSubAccounts } from './subaccounts-seed'
import { mockImportRuns, mockKeyStatus } from './exchange-data'
import { mockSettings } from './vault-data'
import { budgets } from './planning/state'
import { applyManyCategories, manyCategoriesOn } from './demo-categories-many'
import { MANY_LIMITS, manyCategoryInputs } from './demo-categories-many-ops'

let seeded = false

/** Fill the demo history once, on the first command. */
export function seedMock() {
  if (seeded) return
  seeded = true
  if (mockScenario === 'empty' || mockScenario === 'fresh') {
    // Cash comes with the vault; `empty` shows the list before even that.
    mockStores.splice(mockScenario === 'fresh' ? 1 : 0)
    return
  }
  const bank = mockStores[4]
  const scale = mockScenario === 'stress' ? 40 : 1
  const year = yearInputs(bank.id, new Date(), scale).map((input) => mockTransactionFrom(input, priceOf))
  if (manyCategoriesOn) applyManyCategories(mockCategories)
  const many = manyCategoriesOn
    ? manyCategoryInputs(bank.id, new Date()).map((input) => mockTransactionFrom(input, priceOf))
    : []
  mockTransactions.push(
    ...year,
    ...many,
    ...demoTransactions(),
    seedThing('FLAT', 'Квартира', 'Покупка квартиры'),
    seedThing('CAR', 'Машина', 'Покупка машины'),
  )
  seedScenarios()
  seedSalaryAutomation(mockTransactions)
  const tinkoff = mockStores.find((store) => store.name === 'Тинькофф')
  const bybit = mockStores.find((store) => store.name === 'Bybit')
  if (tinkoff && bybit) seedMine(mockTransactionFrom(bybitTransfer(tinkoff.id, bybit.id), priceOf))
  seedGoal()
  seedLoyalty()
  seedSubAccounts()
  seedExchangeImport()
  seedSharedEvents()
  seedPinnedWallets()
  seedBudgets(scale)
  // «Предупредить, если ниже» of the cash forecast (board «Cash forecast — Phone»).
  mockSettings.forecast_floor = String(2000 * scale)
  if (mockScenario === 'stress') seedStress()
}

/** Two wallets pinned under the sidebar's rule (Shell · 7 «Избранные»): the bank and the exchange. */
function seedPinnedWallets() {
  const pinned = ['Тинькофф', 'Bybit']
    .map((name) => mockStores.find((store) => store.name === name && !store.parent_id))
    .filter((store) => store !== undefined)
  mockSettings.pinned = pinned.map((store) => ({ type: 'entity', target: { kind: 'store', id: store.id } }))
}

/** A month limit and three category limits for «Куда ушли деньги» (Home · 1108482): groceries and transport within, clothing over. */
function seedBudgets(scale: number) {
  const limits: [target: BudgetTarget, limit: number][] = [
    ['total', 140000],
    [{ category: 'groceries' }, 32000],
    [{ category: 'transport' }, 8000],
    [{ category: 'entertainment' }, 2000],
    [{ category: 'clothing' }, 5000],
  ]
  if (manyCategoriesOn) limits.push(...MANY_LIMITS)
  for (const [target, limit] of limits) {
    budgets.push({
      id: crypto.randomUUID(),
      active: true,
      target,
      period: 'month',
      limit: String(limit * scale),
      currency: 'rub',
      warn: true,
    })
  }
}

/** Bybit connected, with one import behind it (Wallets-2 · 8): 1 trade, 2 transfers, 3 duplicates. */
function seedExchangeImport() {
  const bybit = mockStores.find((store) => store.kind === 'exchange' && !store.parent_id)
  if (!bybit) return
  mockKeyStatus.value = { ...mockKeyStatus.value, configured: true, hint: '…7Q2f' }
  if (bybit.exchange) bybit.exchange.import_interval_sec = 3600
  const at = new Date()
  at.setHours(at.getHours() - 3, 0, 0, 0)
  mockImportRuns.push({
    id: 'mock-run-1',
    store_id: bybit.id,
    at: at.toISOString(),
    source: 'auto',
    fetched: 6,
    staged: 3,
    known: 3,
    filtered: 0,
    confirmed: 3,
    trades: 1,
    transfers: 2,
    reconcile_tx_id: null,
    error: null,
    // The card history was read; the key cannot read the card itself (card-fx).
    history: {
      purchases: 5,
      refunds: 1,
      conversions: 1,
      airdrops: 0,
      moves: 2,
      updated: 0,
      removed: 0,
      not_matched: 0,
      left_out: 0,
      openings: 1,
      differences: 0,
    },
    not_read: ['card_access'],
  })
}

/** The flat and the car bought before the year began, so capital has property under it. */
function seedThing(symbol: string, name: string, comment: string): Transaction {
  const owner = mockStores.find((row) => row.kind === 'property' && row.name === name)
  const at = new Date()
  at.setMonth(at.getMonth() - 13)
  const input: TransactionInput = {
    type: 'topup',
    common: { ...PLAIN_COMMON, timestamp: at.toISOString(), comment, categories: ['transfer'] },
    store_id: owner?.id ?? mockStores[0].id,
    asset: { symbol, name, coingecko_id: null, chain: null, contract: null },
    amount: '1',
    fee: null,
    from: null,
    // Like the core (V8): buying property names a unit price.
    details: { ...STRESS_DETAILS, unit_price: String(priceOf(symbol) || 1) },
  }
  return mockTransactionFrom(input, priceOf)
}

const PLAIN_COMMON: TxCommonInput = {
  timestamp: '',
  comment: '',
  categories: [],
  flow_id: null,
  contact_id: null,
  price_usd: null,
  fx_override: null,
  price: null,
  price_currency: null,
}

/** A wallet with a long name and a balance in a currency the rates do not know. */
function seedStress() {
  const store = newStore(STRESS_STORE_NAME, 'bank', '#14b8a6')
  mockStores.push(store)
  const input: TransactionInput = {
    type: 'topup',
    common: {
      ...PLAIN_COMMON,
      timestamp: new Date().toISOString(),
      comment: 'Остаток в тенге без курса',
      categories: ['transfer'],
    },
    store_id: store.id,
    asset: STRESS_NO_RATE,
    amount: '1250000',
    fee: null,
    from: null,
    details: STRESS_DETAILS,
  }
  mockTransactions.push(mockTransactionFrom(input, priceOf))
  // Two purchases in the same currency: Spending says the total is a lower bound (Currency-1 · 7).
  const now = new Date()
  for (const day of [3, 5]) {
    const at = new Date(now.getFullYear(), now.getMonth(), Math.min(day, now.getDate()), 13)
    const payment: TransactionInput = {
      type: 'payment',
      common: { ...PLAIN_COMMON, timestamp: at.toISOString(), comment: 'Рынок', categories: ['groceries'] },
      store_id: store.id,
      asset: STRESS_NO_RATE,
      amount: '8500',
      fee: null,
      to: { raw: 'Рынок' },
      details: STRESS_DETAILS,
    }
    mockTransactions.push(mockTransactionFrom(payment, priceOf))
  }
}

/** «Перевод на Bybit»: 45 000 ₽ from the card to the exchange, what the repeat in «Мои» copies. */
function bybitTransfer(from: string, to: string): TransactionInput {
  return {
    type: 'transfer',
    common: {
      timestamp: new Date().toISOString(),
      comment: 'Перевод на Bybit',
      categories: ['transfer'],
      flow_id: null,
      contact_id: null,
      price_usd: null,
      fx_override: null,
      price: null,
      price_currency: null,
    },
    from: { store: from },
    to: { store: to },
    asset: { symbol: 'RUB', name: 'Рубль', coingecko_id: null, chain: 'fiat', contract: null },
    amount: '45000',
    fee: null,
    network: null,
    tx_hash: null,
    debt: null,
  }
}
