/** `get_module_data` in the mock: `kopek_model::module_data` (the rules are in `crates/model/src/app_level.rs`). */

import { txMeta } from '@/shared/lib/transactions'
import { resolve } from './core'
import type { MockCommands } from './core'
import { mockStores, mockTransactions } from './demo'
import { mockDocuments } from './documents/documents'
import { mockTemplates } from './documents/packs'
import { utilities } from './planning/state'
import { mockTaxExports } from './taxes/export'
import { defaultTaxSettings, mockTaxes } from './taxes/settings'

function moduleData(): ModuleData {
  const taxed = JSON.stringify(mockTaxes.settings) !== JSON.stringify(defaultTaxSettings())
  return {
    business:
      taxed ||
      mockTaxExports.length > 0 ||
      mockDocuments.length > 0 ||
      mockTemplates.length > 0 ||
      mockStores.some((store) => store.business) ||
      mockTransactions.some((tx) => txMeta(tx).tax?.payment),
    property: utilities.length > 0 || mockStores.some((store) => store.kind === 'property'),
  }
}

/** Commands: which modules the vault holds data of. */
export const moduleDataCommands: MockCommands = {
  get_module_data: (_call) => resolve(moduleData()),
}
