import { useRoute } from 'vue-router'

import { useHasConversions } from '@/shared/api/conversion-queries'
import { useCryptoModule, isCryptoModuleLocation } from '@/shared/lib/crypto-module'
import { useAreas } from '@/shared/lib/areas'

import type { OpsViewShown } from '../lib/ops-views'

/**
 * Which views of «Операции» show: the bonuses and the taxes with the advanced level, the crypto operations with the
 * crypto module, the conversion report at every level once the vault has a payment with a price in another currency
 * (`useHasConversions`; until that is known only a link that asks for it keeps it). The first group reads the lists of its
 * area (`gated-area.ts`), so the switch, the filter dialog and the palette agree.
 */
export function useOpsViewShown(): OpsViewShown {
  const areas = useAreas()
  const crypto = useCryptoModule()
  const route = useRoute()
  const conversions = useHasConversions()
  return (view) => {
    if (view === 'conversion') {
      return conversions.data.value ?? (conversions.isPending.value && route.query.view === 'conversion')
    }
    const query = { view }
    return (
      areas.shown('money-operations', query) && (crypto.on.value || !isCryptoModuleLocation('money-operations', query))
    )
  }
}
