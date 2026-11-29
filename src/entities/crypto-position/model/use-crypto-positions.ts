import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api'

export const CRYPTO_POSITIONS_KEY = ['crypto', 'positions']

/** The DeFi positions of every followed address (`crypto_list_positions`). */
export const useCryptoPositions = () =>
  useQuery({
    queryKey: CRYPTO_POSITIONS_KEY,
    queryFn: () => call<CryptoPositionView[]>('crypto_list_positions'),
    placeholderData: keepPreviousData,
  })

/**
 * What the positions held over time (`crypto_positions_value_history`): all of them, or one by its record key. The key
 * sits under `CRYPTO_POSITIONS_KEY`, so every refresh of the positions renews it.
 */
export const usePositionsValueHistory = (positionId?: string) =>
  useQuery({
    queryKey: [...CRYPTO_POSITIONS_KEY, 'value-history', positionId ?? 'all'],
    queryFn: () => call<CryptoPositionValuePoint[]>('crypto_positions_value_history', { positionId }),
    placeholderData: keepPreviousData,
  })
