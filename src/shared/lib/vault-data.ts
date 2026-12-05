/** One home for «the vault changed, every screen built from it must re-read». */

import type { Query, QueryClient } from '@tanstack/vue-query'

/**
 * Query roots that do not read the vault's operations: the device and the OS, the network and market feeds
 * (refreshed by `prices-updated` / `rates-updated`), and pure calculators over their own input. Everything else
 * is derived from the vault and goes stale with any change of operations.
 */
const VAULT_INDEPENDENT_ROOTS = new Set([
  // Device and OS state.
  'update-status',
  'security-state',
  'biometric-state',
  'autostart',
  'shortcut-support',
  'custom-themes',
  'vault-link',
  'vault-backups',
  // Quotes, rates and inflation come from the network; the shell refreshes them on their own events.
  'market-rate',
  'convert',
  'convert-amount',
  'fx-table',
  'inflation-overview',
  'data-sources',
  'refresh',
  // Pure calculations over the form's own input.
  'automation-dates',
  'workflow-import-preview',
  'utility-formula-preview',
])

/** `['crypto', 'candles', …]` is a market chart fetched from the network, unlike the rest of `crypto`. */
function isIndependent(queryKey: readonly unknown[]): boolean {
  const [root, second] = queryKey
  if (typeof root !== 'string') return false
  if (root === 'crypto') return second === 'candles'
  return VAULT_INDEPENDENT_ROOTS.has(root) || root.startsWith('calc-')
}

/** Is a query derived from the vault (and so stale after any change of its operations)? */
export function isVaultDerived(query: Pick<Query, 'queryKey'>): boolean {
  return !isIndependent(query.queryKey)
}

/**
 * After anything that creates, edits, deletes, books or reverses operations: every query built from the vault is
 * marked stale and the mounted ones refetch; the rest re-read when their screen opens. Replaces hand-written key
 * lists, which silently missed the screens derived from operations (utilities, debts, budgets, reports…).
 */
export function invalidateVaultData(queryClient: QueryClient): Promise<void> {
  return queryClient.invalidateQueries({ predicate: isVaultDerived })
}
