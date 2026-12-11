/** The planning mock's context over the demo data: what `mockPlanning` is called with. */

import { cardSpending } from './card-spending'
import { mockStores, mockTransactions, priceOf } from './demo'
import { mockCategories, mockTransactionFrom } from './ledger'
import type { PlanningMockContext } from './planning/state'
import { mockAppSettings, mockSettings } from './vault-data'

export function planningContext(): PlanningMockContext {
  return {
    transactions: mockTransactions,
    purchases: cardSpending.read(),
    categories: mockCategories,
    stores: mockStores,
    priceOf,
    transactionFrom: (input, ts) =>
      mockTransactionFrom({ ...input, common: { ...input.common, timestamp: ts } } as TransactionInput, priceOf),
    budgetCurrency: mockSettings.budget_currency || mockAppSettings.base_currency,
  }
}
