import { useCryptoModule, isCryptoModuleLocation } from '@/shared/lib/crypto-module'
import { useAreas } from '@/shared/lib/areas'

import type { OpsViewShown } from '../lib/ops-views'

/**
 * Which views of «Операции» show: the bonuses and the taxes with the advanced level, the crypto operations with the
 * crypto module. Both read the lists of their area (`gated-area.ts`), so the switch, the filter dialog and the palette agree.
 */
export function useOpsViewShown(): OpsViewShown {
  const areas = useAreas()
  const crypto = useCryptoModule()
  return (view) => {
    const query = { view }
    return (
      areas.shown('money-operations', query) && (crypto.on.value || !isCryptoModuleLocation('money-operations', query))
    )
  }
}
