import { type MaybeRefOrGetter, computed, toValue } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'

/** What the form asks the rule: the paying account, what the purchase costs and what it is for. */
export interface ProposalAsk {
  storeId: string
  asset: AssetRef
  amount: string
  categories: string[]
  timestamp: string
  editingTxId?: string
}

/**
 * The rule's cashback for a purchase (`propose_cashback`): asked while the account has a rule and the amount is
 * positive; the previous answer stays while the next one loads (rule 17), so the chip does not flicker on every key.
 */
export function useCashbackProposal(ask: MaybeRefOrGetter<ProposalAsk | null>) {
  return useQuery({
    queryKey: computed(() => ['cashback-proposal', toValue(ask)]),
    queryFn: () => {
      const asked = toValue(ask) as ProposalAsk
      return call<CashbackProposal | null>('propose_cashback', {
        input: {
          store_id: asked.storeId,
          asset: asked.asset,
          amount: asked.amount,
          categories: asked.categories,
          ...(asked.timestamp ? { timestamp: new Date(asked.timestamp).toISOString() } : {}),
          ...(asked.editingTxId ? { editing_tx_id: asked.editingTxId } : {}),
        },
      })
    },
    enabled: computed(() => toValue(ask) !== null),
    placeholderData: keepPreviousData,
  })
}
