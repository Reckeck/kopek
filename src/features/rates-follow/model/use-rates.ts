import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { keepPreviousData, useMutation, useQuery } from '@tanstack/vue-query'

import { FX_TABLE_STALE_MS, useFavoriteCurrencies } from '@/entities/currency'
import { call } from '@/shared/api/ipc'
import { useCryptoModule } from '@/shared/lib/crypto-module'
import { dayAndTime } from '@/shared/lib/day-time'
import { useSettingsStore } from '@/shared/store/settings'

import { type RateGroup, groupOf, moveInGroup, newestRate, rateRows, ratesSummary } from '../lib/rates'

/** What a change of the followed list asks for: the whole new order, and the old one for «Отменить». */
interface ListChange {
  next: string[]
  before: string[]
  kind: 'add' | 'remove' | 'move'
}

/**
 * «Курсы» (owner, 27.11, Q20): the followed currencies (`favorite_currencies` of the app settings) split into fiat
 * and coins, each with its rate, day change and time; the coin group only while the crypto module shows. Adding,
 * removing and moving rewrite the one list, so the ★ in pickers, the base currency's top four and the conversions
 * under an amount follow it.
 */
export function useRates() {
  const { t, locale } = useI18n()
  const settings = useSettingsStore()
  const favorites = useFavoriteCurrencies()
  const module = useCryptoModule()
  const table = useQuery({
    queryKey: ['fx-table'],
    queryFn: () => call<FxTable>('get_fx_table'),
    staleTime: FX_TABLE_STALE_MS,
    placeholderData: keepPreviousData,
  })

  const coins = computed(() => new Set(settings.cryptoCurrencies))
  const group = (code: string): RateGroup => groupOf(code, table.data.value, coins.value)
  const codesOf = (wanted: RateGroup) => favorites.codes.value.filter((code) => group(code) === wanted)

  const fiat = computed(() => rateRows(codesOf('fiat'), table.data.value))
  const crypto = computed(() => rateRows(codesOf('crypto'), table.data.value))
  const base = computed(() => table.data.value?.base ?? settings.baseCurrency)
  /** The rate table decides a code's group and the level decides the coins card: the lists wait for both, nothing moves. */
  const ready = computed(() => table.data.value !== undefined && module.known.value)
  /** The codes a row of «Настройки» names: the coins only while they show. */
  const shown = computed(() => [...codesOf('fiat'), ...(module.on.value ? codesOf('crypto') : [])])
  const summary = computed(() => ratesSummary(shown.value))
  const updated = computed(() => {
    const newest = newestRate([...fiat.value, ...(module.on.value ? crypto.value : [])])
    return newest ? t('settingsRates.updated', { when: dayAndTime(new Date(newest), locale.value) }) : ''
  })

  const change = useMutation({
    mutationFn: (input: ListChange) => favorites.save(input.next),
    meta: {
      success: (_data: unknown, input: unknown) => t(`settingsRates.saved.${(input as ListChange).kind}`),
      error: 'settings.saveFailed',
      undo: (_data: unknown, input: unknown) => favorites.save((input as ListChange).before),
    },
  })
  const before = () => [...favorites.codes.value]
  function add(code: string) {
    const lower = code.trim().toLowerCase()
    if (!lower || favorites.isFavorite(lower)) return
    change.mutate({ next: [...before(), lower], before: before(), kind: 'add' })
  }
  const remove = (code: string) =>
    change.mutate({ next: before().filter((entry) => entry !== code), before: before(), kind: 'remove' })
  function move(code: string, step: number) {
    const wanted = group(code)
    change.mutate({
      next: moveInGroup(before(), code, step, (entry) => group(entry) === wanted),
      before: before(),
      kind: 'move',
    })
  }

  return {
    ready,
    table,
    fiat,
    crypto,
    base,
    cryptoOn: module.on,
    summary,
    updated,
    add,
    remove,
    move,
    pending: change.isPending,
  }
}
