import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'

import { call } from '@/shared/api/ipc'

/** The key of the endpoints of every network: Settings and the editor read the one entry. */
export const CRYPTO_NETWORK_KEY = ['crypto-network-settings'] as const

export function useNetworkSettings() {
  return useQuery({
    queryKey: CRYPTO_NETWORK_KEY,
    queryFn: () => call<NetworkSettings>('crypto_network_settings'),
    placeholderData: keepPreviousData,
  })
}

export function useSaveNetwork() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: SetNetworkSettingsInput) => call<null>('crypto_set_network_settings', { input }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: CRYPTO_NETWORK_KEY }),
    meta: { success: 'cryptoTrack.network.saved', error: 'cryptoTrack.network.saveFailed' },
  })
}

/** What a test is called with: the request and the network's name for the notice. */
export interface TestVariables {
  input: TestNetworkInput
  label: string
}

/**
 * The connection test of one endpoint. The text of the notice comes from here, never from the provider, so nothing a
 * node says reaches the screen; a node that did not answer reads as a notice with the reason to fix it.
 */
export function useTestNetwork() {
  const { t, n } = useI18n()
  return useMutation({
    mutationFn: ({ input }: TestVariables) => call<NetworkTestResult>('crypto_test_network', { input }),
    meta: {
      success: (data: unknown, variables: unknown) => {
        const result = data as NetworkTestResult
        const { label: name } = variables as TestVariables
        if (result.outcome === 'ok') {
          const ms = n(Number(result.latency_ms))
          return result.block === undefined
            ? t('cryptoTrack.network.testOkScout', { name, ms })
            : t('cryptoTrack.network.testOk', { name, ms, block: n(Number(result.block)) })
        }
        return {
          text: t('cryptoTrack.network.testFailed', { name }),
          description: t(`cryptoTrack.network.outcome.${result.outcome}`),
        }
      },
      error: 'cryptoTrack.network.testRefused',
    },
  })
}
