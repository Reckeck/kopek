import { type Ref, computed } from 'vue'
import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'

import { call } from '@/shared/api/ipc'
import { LEDGER_KEYS, PLANNING_KEYS } from '@/shared/lib/planning'

import type { MeterField } from '../lib/meter-fields'
import type { MonthRowModel, UtilityMonthDialogProps } from '../utility-month.types'
import type { useMonthRows } from './use-month-rows'

export interface SaveContext {
  props: UtilityMonthDialogProps
  period: Ref<string>
  /** `YYYY-MM-DD`. */
  date: Ref<string>
  storeId: Ref<string>
  state: ReturnType<typeof useMonthRows>
  trends: Ref<Map<string, UtilityTrend | undefined>>
}

/** The two ways out of the month sheet: the typed readings alone, or the ticked rows paid with their readings. */
export function useMonthSave(context: SaveContext) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const { state, period } = context

  /** A field's typed reading that is new or different from the stored one. */
  const changed = (rows: MonthRowModel[]): MeterField[] =>
    rows
      .flatMap((row) => row.fields)
      .filter((field) => (state.values.value[field.key] ?? '').trim() && state.values.value[field.key] !== field.stored)

  /** The month's stored reading of a field, to correct it rather than add a second one. */
  function storedId(field: MeterField): string | null {
    const month = context.trends.value.get(field.item.id)?.months.find((entry) => entry.period === period.value)
    return month?.readings.filter((reading) => (reading.zone ?? null) === field.zone).at(-1)?.id ?? null
  }

  async function saveReadings(fields: MeterField[]) {
    for (const field of fields) {
      const value = state.values.value[field.key].trim()
      const id = field.stored === null ? null : storedId(field)
      if (id)
        await call('update_meter_reading', {
          input: { id, value, period: period.value, day: null } satisfies UpdateMeterReadingInput,
        })
      else
        await call('add_meter_reading', {
          input: {
            item_id: field.item.id,
            value,
            period: period.value,
            day: null,
            zone: field.zone,
          } satisfies MeterReadingInput,
        })
    }
    return fields.length
  }

  function lineOf(row: MonthRowModel): PayUtilityLine {
    const typed = changed([row])
    const single = typed.length === 1 && typed[0].zone === null
    return {
      item_id: row.line.item.id,
      amount: row.amount,
      reading: single ? state.values.value[typed[0].key].trim() : null,
      reading_day: null,
      zone_readings: single
        ? []
        : typed.map((field) => ({ zone: field.zone ?? '', reading: state.values.value[field.key].trim() })),
    }
  }

  const refresh = () => {
    for (const queryKey of [...LEDGER_KEYS, ...PLANNING_KEYS, ['utility-trend'], ['utility-bill'], ['utilities']])
      void queryClient.invalidateQueries({ queryKey })
  }

  const saveOnly = useMutation({
    mutationFn: () => saveReadings(changed(state.open.value)),
    onSuccess: refresh,
    meta: { error: 'utilities.readingFailed', success: 'utilitiesScreen.readings.saved' },
  })

  const pay = useMutation({
    mutationFn: async () => {
      const ticked = new Set(state.chosen.value)
      await saveReadings(changed(state.open.value.filter((row) => !ticked.has(row))))
      return call<Transaction[]>('pay_utility_bill', {
        input: {
          property_id: context.props.propertyId,
          period: period.value,
          store_id: context.storeId.value,
          timestamp: new Date(`${context.date.value}T12:00:00`).toISOString(),
          lines: state.chosen.value.map(lineOf),
        } satisfies PayUtilityBillInput,
      })
    },
    onSuccess: refresh,
    meta: {
      error: 'utilityBill.failed',
      success: (data) => t('utilityBill.paid', { count: (data as Transaction[]).length }),
    },
  })

  const readingErrors = computed(() =>
    Object.fromEntries(
      state.rows.value
        .flatMap((row) => row.fields)
        .map((field) => {
          const typed = (state.values.value[field.key] ?? '').trim()
          const bad = typed && !(Number(typed) >= Number(field.previous ?? 0))
          return [field.key, bad ? t('utilitiesScreen.readings.belowPrevious') : null]
        }),
    ),
  )

  return { saveOnly, pay, readingErrors }
}
