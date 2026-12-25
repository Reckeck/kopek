import { type Ref, computed } from 'vue'
import { useQuery } from '@tanstack/vue-query'

import { useCryptoAccounts, useCryptoSyncStatus } from '@/entities/crypto-account'
import { useCryptoRisks } from '@/entities/crypto-risk'
import { call } from '@/shared/api/ipc'

import {
  attentionList,
  cryptoRiskItems,
  looseDepositItems,
  needsRates,
  ratesOld,
  staleValuations,
  syncProblems,
  unpricedAccounts,
} from '../lib/capital-attention'

/**
 * «Требует внимания» of «Капитал» (Q37): property not revalued, old prices and rates, failed reads of followed
 * addresses, the crypto risks (one row) and accounts with a balance the app cannot value. The crypto reads count only with the module on.
 */
export function useCapitalAttention(roots: Ref<StoreTreeNode[]>, base: Ref<string>, cryptoOn: Ref<boolean>) {
  // Deduped with the shell's identical query.
  const summary = useQuery({
    queryKey: ['summary'],
    queryFn: () => call<PortfolioSummary>('get_summary'),
    staleTime: 60_000,
  })
  const accounts = useCryptoAccounts()
  const sync = useCryptoSyncStatus()
  const risks = useCryptoRisks()
  return computed(() => {
    const now = Date.now()
    const crypto = cryptoOn.value
      ? [...syncProblems(accounts.data.value ?? [], sync.data.value), ...cryptoRiskItems(risks.data.value)]
      : []
    return attentionList([
      ...crypto,
      ...unpricedAccounts(roots.value),
      ...ratesOld(summary.data.value?.prices_as_of, needsRates(roots.value, base.value), now),
      ...staleValuations(roots.value, now),
      ...looseDepositItems(roots.value),
    ])
  })
}
