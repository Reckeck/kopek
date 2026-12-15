import { AGENT_KEYS } from '@/entities/agent'
import { CRYPTO_OPERATIONS_KEY } from '@/entities/crypto-tx'
import { useQueryClient } from '@tanstack/vue-query'

import { PRICED_KEYS } from '@/features/price-refresh'
import { useBackendEvent } from '@/shared/api/use-backend-event'
import { notify } from '@/shared/lib/notify'
import { invalidateVaultData } from '@/shared/lib/vault-data'
import { WORKFLOW_KEYS } from '@/shared/lib/workflow'

/**
 * What the background (scheduler, poller, price refresh) changed, so the
 * screens drop the stale data: one table of event → query keys.
 */
export function useCacheEvents() {
  const queryClient = useQueryClient()
  const invalidate = (keys: ReadonlyArray<readonly unknown[]>) => {
    for (const queryKey of keys) void queryClient.invalidateQueries({ queryKey })
  }

  // The background poller records fills as operations of the crypto module
  // (spec E7); there is no staging queue any more.
  useBackendEvent('bybit-import-pending', () => invalidate([CRYPTO_OPERATIONS_KEY]))

  // A refresh that priced operations saved without a price changes their
  // badges and every cost basis built on them.
  // New quotes or rates, whoever fetched them (button, tray, the device's timer, a rate the
  // transaction form needed): every figure in a currency re-reads once, from here.
  useBackendEvent<RefreshResult>('prices-updated', (result) => {
    queryClient.setQueryData(['refresh'], result)
    invalidate(PRICED_KEYS)
    if (result.restamped)
      invalidate([['transactions'], ['store'], ['store-pnl'], ['store-history'], ['history'], ['summary']])
  })

  // Inflation or the key rate came in (the daily fetch, `Refresh`, a mode change).
  useBackendEvent('rates-updated', () =>
    invalidate([['inflation-overview'], ['report'], ['interest-tax'], ['products', 'inflation']]),
  )
  // Own data sources (plan I2) feed inflation and asset prices.
  useBackendEvent('sources-updated', () => {
    invalidate([['data-sources'], ['inflation-overview'], ['report'], ['products', 'inflation']])
    invalidate(PRICED_KEYS)
  })
  // A background pass of the crypto module finished for one address: its positions,
  // operations, tokens and read status all change, and so does every holding the
  // engine contributes — a wallet's sum and the dashboard total are built from them.
  // Without this the screen keeps 30-second-stale data until the user navigates away.
  useBackendEvent('crypto-updated', () => void invalidateVaultData(queryClient))
  useBackendEvent('automation-created', () => void invalidateVaultData(queryClient))
  // An agent's write went through (spec vault-cli): its area's screens and the owner's journal read again.
  useBackendEvent('agent-changed', () => {
    void invalidateVaultData(queryClient)
    invalidate([AGENT_KEYS.list, AGENT_KEYS.journal])
  })
  // Runs in the background may leave questions, queued operations or sleeping runs.
  useBackendEvent('workflows-ran', () => invalidate([WORKFLOW_KEYS.runs, WORKFLOW_KEYS.queue, WORKFLOW_KEYS.waits]))
  useBackendEvent('price-alert', () => invalidate([['price-alerts']]))
  useBackendEvent('reminder-due', () => invalidate([['reminders']]))
  // The scheduler made or moved automatic reminders.
  useBackendEvent('reminders-changed', () => invalidate([['reminders']]))
  useBackendEvent('enrichment-ready', () => {
    invalidate([['enrichments']])
    notify.info('enrichment.event')
  })

  return { invalidate }
}
