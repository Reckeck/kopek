import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { invalidateVaultData } from '@/shared/lib/vault-data'

/** The item of a planned distribution part: BQ8 answers it with «Перевёл / Позже / Не буду». */
export const isPartItem = (item: Pick<ExpectedItem, 'source'>) => Boolean(item.source && 'distribution' in item.source)

function useRefresh() {
  const queryClient = useQueryClient()
  return () => {
    void invalidateVaultData(queryClient)
  }
}

/**
 * BQ8 (T113): «Переведу позже» turns a part's transfer into a planned item that keeps its money out of spendable;
 * «Перевёл» books it, «Не буду» leaves the money on the card. «Позже» is the item's own «Сдвинуть».
 */
export function useDistributionPart() {
  const refresh = useRefresh()
  const plan = useMutation({
    mutationFn: (input: PlanDistributionPartInput) => call<ExpectedItem>('plan_distribution_part', { input }),
    onSettled: refresh,
    meta: { success: 'distributionPart.planned', error: 'distributionPart.failed' },
  })
  const complete = useMutation({
    mutationFn: (item: ExpectedItem) => call<ExpectedItem>('complete_distribution_part', { id: item.id }),
    onSettled: refresh,
    meta: { success: 'distributionPart.moved', error: 'distributionPart.failed' },
  })
  const drop = useMutation({
    mutationFn: (item: ExpectedItem) => call<ExpectedItem>('drop_distribution_part', { id: item.id }),
    onSettled: refresh,
    meta: { success: 'distributionPart.dropped', error: 'distributionPart.failed' },
  })
  return { plan, complete, drop }
}
