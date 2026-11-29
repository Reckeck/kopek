import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import { CRYPTO_ACCOUNTS_KEY, useCryptoSyncStatus } from '@/entities/crypto-account'
import { call } from '@/shared/api/ipc'
import { useCryptoModule } from '@/shared/lib/crypto-module'
import { useSettingsStore } from '@/shared/store/settings'

export interface SourceSwitch {
  id: 'rates' | 'prices' | 'addresses' | 'enrichment'
  on: boolean
  /** Always on: the app cannot count without it. */
  fixed: boolean
}

/**
 * «Источники данных» (board 396588): the four outside services and whether each is on. Rates and prices are always
 * read; the addresses follow the crypto consent; the fee by hash is the lookup consent (unset = ask every time).
 */
export function useSources() {
  const { t } = useI18n()
  const settings = useSettingsStore()
  const queryClient = useQueryClient()
  const crypto = useCryptoSyncStatus()
  /** Following addresses and the networks are the crypto module's: listed only while it shows (owner, Q17). */
  const module = useCryptoModule()
  const networks = useQuery({
    queryKey: ['crypto-network-settings'],
    queryFn: () => call<NetworkSettings>('crypto_network_settings'),
    placeholderData: keepPreviousData,
  })

  const switches = computed(() => {
    const all: SourceSwitch[] = [
      { id: 'rates', on: true, fixed: true },
      { id: 'prices', on: true, fixed: true },
      { id: 'addresses', on: crypto.data.value?.consent === true, fixed: false },
      { id: 'enrichment', on: settings.app?.enrichment_opt_in === true, fixed: false },
    ]
    return all.filter((item) => item.id !== 'addresses' || module.on.value)
  })
  /** The fee lookup was never answered: the switch is off and asks every time. */
  const enrichmentAsks = computed(() => (settings.app?.enrichment_opt_in ?? null) === null)

  const consent = useMutation({
    mutationFn: (on: boolean) => call<null>('crypto_set_tracking_consent', { consent: on }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: CRYPTO_ACCOUNTS_KEY }),
    meta: { success: 'settings.saved', error: 'settings.saveFailed' },
  })
  const enrichmentOff = useMutation({
    mutationFn: () => settings.updateApp({ enrichment_opt_in: false }),
    meta: { success: 'settings.saved', error: 'settings.saveFailed' },
  })

  /** Turning the lookup on goes through its consent sheet (board 396709), so the user sees what leaves. */
  function toggle(id: SourceSwitch['id'], on: boolean) {
    if (id === 'addresses') consent.mutate(on)
    else if (id === 'enrichment' && on) settings.enrichmentConsentOpen = true
    else if (id === 'enrichment') enrichmentOff.mutate()
  }

  const networkCount = computed(() => networks.data.value?.networks.length ?? 0)
  const onCount = computed(() => switches.value.filter((item) => item.on).length)
  const label = computed(() => t('settingsScreen.sourcesOn', { count: onCount.value }))

  return {
    switches,
    enrichmentAsks,
    toggle,
    networkCount,
    label,
    cryptoModule: module.on,
    pending: computed(() => consent.isPending.value),
  }
}

/** The «4 включено» of the «Источники данных» row. */
export function useSourcesSummary() {
  return useSources().label
}
