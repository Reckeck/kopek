import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { CRYPTO_OP_QUERY_KEYS, cryptoOpFilterFromQuery, cryptoOpFilterToQuery } from './crypto-op-filter'

/**
 * The filter lives in the address (`?chain=&token=&…`), so a link from another screen lands on a narrowed list and
 * «Back» returns to it; the open card (`?op=`) is `useCryptoOpOpen` (`shared/lib/crypto-op-card`). `accountIds` are the accounts the screen fixes.
 */
export function useCryptoOpRoute(accountIds: () => string[]) {
  const route = useRoute()
  const router = useRouter()

  const filter = computed(() => cryptoOpFilterFromQuery(route.query, accountIds()))
  function setFilter(next: CryptoOpFilter) {
    const rest = { ...route.query }
    for (const key of CRYPTO_OP_QUERY_KEYS) delete rest[key]
    void router.replace({ query: { ...rest, ...cryptoOpFilterToQuery(next, accountIds().length > 0) } })
  }

  return { filter, setFilter }
}
