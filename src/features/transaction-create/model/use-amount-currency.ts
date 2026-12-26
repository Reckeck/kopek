import { type MaybeRefOrGetter, type WritableComputedRef, computed, toValue, watch } from 'vue'

import { currencyChips } from '../lib/quick-currency'
import { useQuickAsset } from './use-quick-asset'
import { useWalletCurrencies } from './use-wallet-currencies'

/**
 * The currency chips of one wallet of the quick form (Q3, Q71): shown on cash and an unbound bank account only
 * (`picksCurrency`), the wallet's own currency first and then what else it holds; the lit chip is `code` (blank = the
 * wallet's own, or `current` — an edited operation's). A code belongs to its wallet: another wallet clears it, unless `keep`.
 */
export function useAmountCurrency(
  storeId: MaybeRefOrGetter<string>,
  code: WritableComputedRef<string>,
  current: MaybeRefOrGetter<string | undefined> = undefined,
  keep: MaybeRefOrGetter<boolean> = false,
) {
  const wallet = useWalletCurrencies(storeId)
  const own = useQuickAsset(storeId)
  // The chips keep their order while one is picked: the wallet's own currency first, not the lit one.
  const codes = computed(() => currencyChips(own.value?.symbol, wallet.held.value))
  const shown = computed(() => wallet.picks.value && codes.value.length > 0)
  const picked = computed({
    get: () => (code.value || toValue(current) || codes.value[0] || '').toUpperCase(),
    set: (next: string) => {
      code.value = next
    },
  })
  // A code set together with its wallet (an opening on a request, a repeat in baht) stays; another wallet alone clears it.
  watch(
    () => [toValue(storeId), code.value] as const,
    ([wallet, next], [before, previous]) => {
      if (wallet !== before && next === previous && !toValue(keep)) code.value = ''
    },
  )
  return { codes, shown, picked }
}
