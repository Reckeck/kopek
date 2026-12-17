import { computed } from 'vue'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { invalidateVaultData } from '@/shared/lib/vault-data'

/**
 * What a paid month's meter block changes: the operation's formula (`None` = the item's) and the reading, which
 * then counts as typed and counts the later derived ones again.
 */
export function useMonthMeterEdit(itemId: () => string, period: () => string) {
  const queryClient = useQueryClient()
  const refresh = () => void invalidateVaultData(queryClient)

  const saveFormula = useMutation({
    mutationFn: (formula: string | null) =>
      call<UtilityMonthMeter>('set_utility_month_formula', { itemId: itemId(), period: period(), formula }),
    onSuccess: refresh,
    meta: { error: 'utilityMonth.meter.formulaFailed', success: 'utilityMonth.meter.formulaSaved' },
  })

  /** `typedId`: the month's typed reading to correct; without it the reading is added (and replaces a derived one). */
  const saveReading = useMutation({
    mutationFn: ({ value, typedId }: { value: string; typedId: string | null }) =>
      typedId
        ? call('update_meter_reading', {
            input: { id: typedId, value, period: period(), day: null } satisfies UpdateMeterReadingInput,
          })
        : call('add_meter_reading', {
            input: {
              item_id: itemId(),
              value,
              period: period(),
              day: null,
              zone: null,
            } satisfies MeterReadingInput,
          }),
    onSuccess: refresh,
    meta: { error: 'utilities.readingFailed', success: 'utilitiesScreen.readings.saved' },
  })

  return { saveFormula, saveReading }
}

/** The id of the month's typed reading of a one-rate meter, to correct it rather than add a second one. */
export function useTypedReadingId(itemId: () => string, period: () => string, enabled: () => boolean) {
  const query = useQuery({
    queryKey: computed(() => ['utility-trend', itemId()]),
    queryFn: () => call<UtilityTrend>('get_meter_trend', { itemId: itemId() }),
    enabled: computed(enabled),
    placeholderData: keepPreviousData,
  })
  return computed(
    () =>
      query.data.value?.months
        .find((month) => month.period === period())
        ?.readings.filter((reading) => !reading.zone && (reading.source ?? 'typed') === 'typed')
        .at(-1)?.id ?? null,
  )
}
