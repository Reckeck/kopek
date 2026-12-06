/** The planning mock's context over the demo data: what `mockPlanning` is called with. */

import { mockStores, mockTransactions, priceOf } from './demo'
import { mockCategories, mockTransactionFrom } from './ledger'
import type { PlanningMockContext } from './planning/state'
import { mockAppSettings, mockSettings } from './vault-data'

export function planningContext(): PlanningMockContext {
  return {
    transactions: mockTransactions,
    categories: mockCategories,
    stores: mockStores,
    priceOf,
    transactionFrom: (input, ts) =>
      mockTransactionFrom({ ...input, common: { ...input.common, timestamp: ts } } as TransactionInput, priceOf),
    budgetCurrency: mockSettings.budget_currency || mockAppSettings.base_currency,
  }
}
