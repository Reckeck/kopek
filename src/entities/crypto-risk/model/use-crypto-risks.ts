import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { useBackendEvent } from '@/shared/api/use-backend-event'
import { useCryptoModule } from '@/shared/lib/crypto-module'

import { CRYPTO_RISKS_KEY } from './keys'

/**
 * The risk findings (`crypto_list_risks`): asked only while the module is on (level 3, not switched off), read again
 * when new prices arrive (the depeg and the concentration rules read them); a finished pass of the crypto module
 * already refreshes the whole `crypto` tree (`crypto-updated`).
 */
export function useCryptoRisks() {
  const queryClient = useQueryClient()
  const module = useCryptoModule()
  useBackendEvent('prices-updated', () => void queryClient.invalidateQueries({ queryKey: CRYPTO_RISKS_KEY }))
  return useQuery({
    queryKey: CRYPTO_RISKS_KEY,
    queryFn: () => call<CryptoRisksView>('crypto_list_risks'),
    enabled: module.on,
    placeholderData: keepPreviousData,
  })
}
