import { type MaybeRefOrGetter, computed, toValue } from 'vue'
import { useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { fiatRef } from '@/shared/lib/asset-ref'
import { useSettingsStore } from '@/shared/store/settings'

import { walletOwnAsset } from '../lib/quick-currency'

/**
 * The asset a quick operation is written in: the one the wallet is bound to, else its largest
 * position, else the base currency (an empty bank or cash wallet). `null` while it is not known. A `code` (the
 * currency chosen on an unbound cash or bank wallet, `picksCurrency`) wins over all of it.
 */
export function useQuickAsset(storeId: MaybeRefOrGetter<string>, code: MaybeRefOrGetter<string> = '') {
  const settings = useSettingsStore()
  const overview = useQuery({
    // no placeholder: the asset is this wallet's own, not the last one's
    queryKey: computed(() => ['store', toValue(storeId), false]),
    queryFn: () => call<StoreOverview>('get_store_overview', { storeId: toValue(storeId), includeChildren: false }),
    enabled: computed(() => toValue(storeId) !== ''),
  })

  return computed<AssetRef | null>(() => {
    const chosen = toValue(code)
    if (chosen) return fiatRef(chosen)
    if (!overview.isSuccess.value) return null
    return walletOwnAsset(overview.data.value, settings.appLoaded ? settings.baseCurrency : null)
  })
}
