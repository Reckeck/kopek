/** The entry point: finds the command, or hands it to planning and workflows. */

import { planningContext } from './planning-context'
import { mockPlanning } from './planning'
import { planFromSum } from './planning/utility-from-sum'
import { conversionCommands } from './conversion'
import { cashbackCommands } from './planning/cashback'
import { mockWorkflows } from './workflows'
import { appSettingsOutsideCommands, notificationsCommands, vaultCommands } from './commands-app'
import { categoryCommands } from './commands-categories'
import { budgetActionCommands } from './commands-budget-actions'
import { devReportCommands } from './commands-dev'
import { bybitImportStagingCommands, exchangeAccountsCommands, exchangeReadOnlyCommands } from './commands-exchange'
import { attachmentCommands } from './commands-attachments'
import { bulkCommands } from './commands-bulk'
import { cryptoAccountsCommands } from './commands-crypto-accounts'
import { cryptoLinksCommands } from './commands-crypto-links'
import { cryptoNetworkCommands } from './commands-crypto-network'
import { cryptoOperationsCommands } from './commands-crypto-operations'
import { cryptoPurchasesCommands } from './commands-crypto-purchases'
import { cryptoPositionsCommands } from './commands-crypto-positions'
import { cryptoRisksCommands } from './commands-crypto-risks'
import { cryptoRelationsCommands } from './commands-crypto-relations'
import { cryptoSyncCommands } from './commands-crypto-sync'
import { cryptoTokensCommands } from './commands-crypto-tokens'
import { cryptoTransitionCommands } from './commands-crypto-transition'
import { cryptoWipeCommands } from './commands-crypto-wipe'
import { contactsCommands, transactionsCommands } from './commands-ledger'
import { contactsCompanyCommands } from './commands-contacts-company'
import { loyaltyDepositCommands } from './commands-loyalty'
import { productCommands } from './commands-products'
import { depositCommands } from './commands-deposit'
import { sharedEventCommands } from './commands-shared-events'
import { sharedMoneyCommands } from './commands-shared-money'
import { sharedSettleCommands } from './commands-shared-settle'
import { ratesCommands } from './commands-rates'
import { updatesCommands } from './commands-updates'
import { themesCommands } from './themes'
import { sourcesCommands } from './commands-sources'
import { storeTreeCommands } from './commands-store-tree'
import { groupOnlyCommands } from './commands-group-only'
import { storeCurrencyCommands } from './commands-store-currency'
import { valuationCommands } from './commands-valuation'
import { vehicleCommands } from './commands-vehicle'
import { syncCommands } from './commands-sync'
import { pairQrCommands } from './commands-pair-qr'
import { agentsCommands } from './commands-agents'
import { transferCommands } from './commands-transfer'
import { vaultBackupsCommands } from './commands-vault-backups'
import { vaultFilesCommands } from './commands-vault-files'
import { vaultPasswordCommands } from './commands-vault-password'
import { moduleDataCommands } from './commands-module-data'
import { overviewCommands, walletsCommands } from './commands-wallets'
import { resolve } from './core'
import type { MockCommands } from './core'
import { sandboxCommands } from './commands-sandbox'
import { securityAutolockCommands } from './commands-security-autolock'
import { securityBiometricCommands } from './commands-security-biometric'
import { securityKeysCommands } from './commands-security-keys'
import { securityRaiseCommands } from './commands-security-raise'
import { securityStateCommands } from './commands-security-state'
import { keepPristine, refusedInSandbox } from './sandbox-state'
import { seedMock } from './scenario-seed'
import { mockSettings } from './vault-data'
import { mockScenario } from './scenario'

/** Every command the browser mock answers, by name. */
const MOCK_COMMANDS: MockCommands = {
  ...vaultCommands,
  ...categoryCommands,
  ...vaultFilesCommands,
  ...vaultBackupsCommands,
  ...vaultPasswordCommands,
  ...sandboxCommands,
  ...syncCommands,
  ...transferCommands,
  ...pairQrCommands,
  ...agentsCommands,
  ...notificationsCommands,
  ...appSettingsOutsideCommands,
  ...contactsCommands,
  ...contactsCompanyCommands,
  ...transactionsCommands,
  ...cashbackCommands,
  ...conversionCommands,
  ...bulkCommands,
  ...attachmentCommands,
  ...exchangeReadOnlyCommands,
  ...bybitImportStagingCommands,
  ...walletsCommands,
  ...moduleDataCommands,
  ...storeTreeCommands,
  ...groupOnlyCommands,
  ...storeCurrencyCommands,
  ...vehicleCommands,
  ...valuationCommands,
  ...overviewCommands,
  ...loyaltyDepositCommands,
  ...productCommands,
  ...depositCommands,
  ...sharedEventCommands,
  ...sharedSettleCommands,
  ...sharedMoneyCommands,
  ...ratesCommands,
  ...updatesCommands,
  ...themesCommands,
  ...sourcesCommands,
  ...exchangeAccountsCommands,
  ...devReportCommands,
  ...budgetActionCommands,
  ...securityStateCommands,
  ...securityAutolockCommands,
  ...securityRaiseCommands,
  ...securityBiometricCommands,
  ...securityKeysCommands,
  // Crypto module (stage 2): every command answers UNSUPPORTED until its spec fills it.
  ...cryptoAccountsCommands,
  ...cryptoTokensCommands,
  ...cryptoOperationsCommands,
  ...cryptoPurchasesCommands,
  ...cryptoSyncCommands,
  ...cryptoNetworkCommands,
  ...cryptoWipeCommands,
  ...cryptoLinksCommands,
  ...cryptoRelationsCommands,
  ...cryptoTransitionCommands,
  ...cryptoPositionsCommands,
  ...cryptoRisksCommands,
}

/** What still answers in the `error` scenario: enough to unlock and reach the screen. */
const BOOT_COMMANDS = new Set(
  Object.keys({
    ...vaultCommands,
    ...categoryCommands,
    ...vaultFilesCommands,
    ...appSettingsOutsideCommands,
    ...notificationsCommands,
  }),
)

export function mock(cmd: string, rawArgs?: Record<string, unknown>): Promise<unknown> {
  seedMock()
  keepPristine()
  if (mockScenario === 'error' && !BOOT_COMMANDS.has(cmd)) {
    return new Promise((_, fail) =>
      setTimeout(() => fail({ code: 'MOCK_ERROR', message: `Сценарий error: ${cmd} отказал` }), 30),
    )
  }
  // Like Tauri, which sends arguments as JSON: detaches Vue proxies the mock would otherwise store.
  const args = rawArgs ? (JSON.parse(JSON.stringify(rawArgs)) as Record<string, unknown>) : rawArgs
  const body = args?.input as Record<string, unknown> | undefined
  const refused = refusedInSandbox(cmd)
  if (refused) return Promise.reject(refused)
  const handler = MOCK_COMMANDS[cmd]
  if (handler) return handler({ cmd, args, body })
  try {
    const flowed = mockWorkflows(cmd, args)
    if (flowed !== undefined) return resolve(flowed)
  } catch (err) {
    return Promise.reject(err)
  }
  // The meter of a payment that is not a meter's is a real `null`; the planning chain below would turn it into `{}`.
  if (cmd === 'utility_tx_meter') return resolve(planFromSum(cmd, args))
  const planned = mockPlanning(cmd, args, planningContext(), mockSettings)
  return resolve(planned ?? {})
}
