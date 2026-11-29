import { type Ref, computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { useFormValidation } from '@/shared/lib/form'
import { LEDGER_KEYS, PLANNING_KEYS } from '@/shared/lib/planning'
import { billPeriodOf, shiftPeriod } from '@/shared/lib/utility-period'

import { type BackdateRow, backdateInput, buildBackdateRows, readingsBefore, zonesOf } from '../lib/backdate-rows'

/** Ids a run wrote: its undo takes back exactly them. */
const idsOf = (done: BackdateUtilityResult) => [
  ...done.readings.map((reading) => reading.id),
  ...done.payments.map((tx) => Object.values(tx)[0].meta.id as string),
]

const nonEmpty = (values: Record<string, string>) =>
  Object.fromEntries(Object.entries(values).filter(([, value]) => value.trim()))

/** The field key of a row's control: `<period>:<zone>` for a reading, `<period>` for an amount. */
export const fieldOf = (period: string, zone?: string) => (zone === undefined ? period : `${period}:${zone}`)

/**
 * «За прошлые месяцы…» (Q93b): the months from a start up to the bill on screen, each with its reading (a field per
 * zone) or its amount; months already paid are shown filled and skipped. Rule 13: a reading below the one before it
 * and an amount that is not positive stop the save with a message under the field.
 */
export function useBackdateUtility(item: Ref<UtilityItem | null>, open: Ref<boolean>) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const current = billPeriodOf(new Date())
  const from = ref(shiftPeriod(current, -3))
  const readingsOnly = ref(false)
  const storeId = ref('')
  const rows = ref<BackdateRow[]>([])
  const metered = computed(() => Boolean(item.value && 'metered' in item.value.kind))
  const zones = computed(() => (item.value ? zonesOf(item.value) : []))
  const needsStore = computed(() => !readingsOnly.value && !item.value?.store_id)

  const trend = useQuery({
    queryKey: computed(() => ['utility-trend', item.value?.id]),
    queryFn: () => call<UtilityTrend>('get_meter_trend', { itemId: item.value?.id }),
    enabled: computed(() => open.value && Boolean(item.value)),
    placeholderData: keepPreviousData,
  })
  const loaded = computed(() => trend.data.value?.item_id === item.value?.id && !trend.isFetching.value)
  /** Rebuilt when the sheet opens, the start moves or the history arrives; what was typed for a month stays. */
  watch(
    [open, from, () => item.value?.id, loaded],
    ([isOpen], [wasOpen]) => {
      if (!open.value || !item.value) return
      const typed =
        isOpen && wasOpen ? new Map(rows.value.filter((row) => !row.paid).map((row) => [row.period, row])) : new Map()
      rows.value = buildBackdateRows(
        item.value,
        loaded.value ? (trend.data.value ?? null) : null,
        from.value,
        current,
      ).map((row) => {
        const kept = typed.get(row.period)
        return kept && !row.paid
          ? {
              ...row,
              readings: { ...row.readings, ...nonEmpty(kept.readings) },
              amount: kept.amount.trim() ? kept.amount : row.amount,
            }
          : row
      })
    },
    { immediate: true },
  )

  const errors = computed(() => {
    const out: Record<string, string | null> = {}
    if (!item.value) return out
    const floor = { ...readingsBefore(item.value, trend.data.value ?? null, from.value) }
    for (const row of rows.value) {
      if (row.paid) continue
      if (!metered.value) {
        if (row.amount.trim() && !(Number(row.amount) > 0)) out[fieldOf(row.period)] = t('utilityBackdate.positive')
        continue
      }
      for (const zone of zones.value) {
        const typed = row.readings[zone]?.trim()
        if (!typed) continue
        const value = Number(typed)
        const below = floor[zone]
        if (Number.isNaN(value) || value < 0) out[fieldOf(row.period, zone)] = t('utilityBackdate.positive')
        else if (below !== null && below !== undefined && value < below)
          out[fieldOf(row.period, zone)] = t('utilityBackdate.below', { value: below })
        else floor[zone] = value
      }
    }
    if (needsStore.value && !storeId.value) out.store = t('utilityBackdate.storeRequired')
    return out
  })
  const form = useFormValidation(errors, { resetOn: open })

  const run = useMutation({
    mutationFn: () =>
      call<BackdateUtilityResult>('backdate_utility', {
        input: backdateInput(
          item.value as UtilityItem,
          rows.value,
          readingsOnly.value,
          needsStore.value ? storeId.value || null : null,
        ),
      }),
    onSuccess: () => {
      for (const queryKey of [['utilities'], ['utility-trend'], ['utility-bill'], ...LEDGER_KEYS, ...PLANNING_KEYS])
        void queryClient.invalidateQueries({ queryKey })
      open.value = false
    },
    meta: {
      error: 'utilityBackdate.failed',
      success: (done) => {
        const result = done as BackdateUtilityResult
        const months = new Set([
          ...result.readings.map((reading) => reading.period),
          ...result.payments.map((tx) => Object.values(tx)[0].meta.timestamp.slice(0, 7)),
        ])
        return months.size
          ? t('utilityBackdate.done', { count: months.size }, months.size)
          : t('utilityBackdate.nothing')
      },
      undo: (done) => call<null>('undo_utility_backdate', { ids: idsOf(done as BackdateUtilityResult) }),
    },
  })

  return { current, from, readingsOnly, storeId, rows, metered, zones, needsStore, form, run, trend }
}
