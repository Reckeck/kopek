import { computed, toValue } from 'vue'
import type { MaybeRefOrGetter } from 'vue'

import { useTaxBoard } from '@/features/tax-settings-edit'

/**
 * What a business account holds (board «Account — business»): the balance, the tax reserve set aside while the
 * reserve is on, and the free part. The reserve is the year's whole «отложено» (the core keeps no share per account),
 * so the free part is the balance less it, never below zero.
 */
export function useBusinessHold(amount: MaybeRefOrGetter<string | number>) {
  const board = useTaxBoard()
  const reserved = computed(() => {
    const reserve = board.data.value?.reserve
    return reserve?.enabled ? Number(reserve.set_aside) : 0
  })
  const free = computed(() => Math.max(0, Number(toValue(amount)) - reserved.value))
  return { reserved, free }
}
