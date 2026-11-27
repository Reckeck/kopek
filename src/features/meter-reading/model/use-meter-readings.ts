import { type Ref, computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { useResetAfterClose } from '@/shared/lib/close-reset'
import { useFormValidation } from '@/shared/lib/form'
import { PLANNING_KEYS } from '@/shared/lib/planning'

import { type MeterField, aboveUsualPct, meterFields, usedOf } from '../lib/meter-fields'
import type { MeterReadingsDialogProps } from '../meter-reading.types'

/**
 * «Показания · за октябрь» (boards 482513, 1029496): a field per meter (per zone), the month's sum of each meter as
 * it is typed, the bill it makes, and one save that records or corrects every changed reading.
 */
export function useMeterReadings(props: MeterReadingsDialogProps, open: Ref<boolean>) {
  const { t } = useI18n()
  const queryClient = useQueryClient()

  const bill = useQuery({
    // no placeholder: a watcher fills the fields from this month's data
    queryKey: computed(() => ['utility-bill', props.propertyId, props.period]),
    queryFn: () => call<UtilityBill>('get_utility_bill', { propertyId: props.propertyId, period: props.period }),
    enabled: computed(() => open.value && Boolean(props.propertyId)),
  })
  const fields = computed(() => meterFields(bill.data.value?.lines ?? []))
  const meters = computed(() => [...new Map(fields.value.map((field) => [field.item.id, field.item])).values()])
  const trends = useQueries({
    queries: computed(() =>
      meters.value.map((item) => ({
        queryKey: ['utility-trend', item.id],
        queryFn: () => call<UtilityTrend>('get_meter_trend', { itemId: item.id }),
        enabled: open.value,
      })),
    ),
  })
  const trendOf = (itemId: string) => trends.value[meters.value.findIndex((item) => item.id === itemId)]?.data

  const values = ref<Record<string, string>>({})
  watch(
    [open, fields],
    () => {
      if (!open.value) return
      values.value = Object.fromEntries(
        fields.value.map((field) => [field.key, values.value[field.key] || field.stored || '']),
      )
    },
    { immediate: true },
  )
  /** The closing dialog keeps the typed readings while it slides away. */
  useResetAfterClose(open, () => (values.value = {}))

  /** Each meter's readings as typed, once every zone has a reading at or above the previous one. */
  const typed = computed(() =>
    meters.value.map((item) => {
      const own = fields.value.filter((field) => field.item.id === item.id)
      const ready = own.every((field) => usedOf(field.previous, values.value[field.key] ?? '') !== null)
      const readings = own.map((field) => ({
        zone: field.zone,
        previous: field.previous ?? '0',
        current: values.value[field.key] ?? '',
      }))
      return { item, readings: ready ? readings : null }
    }),
  )
  const previews = useQueries({
    queries: computed(() =>
      typed.value.map(({ item, readings }) => {
        const meter = 'metered' in item.kind ? item.kind.metered : null
        const input: UtilityFormulaInput = {
          tariff: meter?.tariff ?? '0',
          formula: meter?.formula ?? null,
          zones: meter?.zones ?? [],
          readings: readings ?? [],
          days: null,
        }
        return {
          queryKey: ['utility-formula-preview', input],
          queryFn: () => call<UtilityFormulaPreview>('preview_utility_formula', { input }),
          enabled: open.value && readings !== null,
        }
      }),
    ),
  })
  /** A meter's sum from its typed readings; `null` until they make one. */
  function amountOf(itemId: string): number | null {
    const index = typed.value.findIndex((entry) => entry.item.id === itemId)
    if (index < 0 || !typed.value[index].readings) return null
    const amount = previews.value[index]?.data?.amount
    return amount ? Number(amount) : null
  }
  const aboveUsual = (itemId: string) => aboveUsualPct(amountOf(itemId), trendOf(itemId)?.average ?? null)

  /** The bill these readings make: the meters by what is typed, the rest as the bill has them; rent an automation pays is left out. */
  const total = computed(() =>
    (bill.data.value?.lines ?? []).reduce((sum, line) => {
      if ('housing' in line.item.kind && line.item.kind.housing.automation_id) return sum
      if ('metered' in line.item.kind)
        return sum + (amountOf(line.item.id) ?? Number(line.amount ?? line.estimate ?? 0))
      return sum + Number(line.amount ?? 0)
    }, 0),
  )
  const currency = computed(() => bill.data.value?.lines[0]?.item.currency ?? '')

  const form = useFormValidation(
    () =>
      Object.fromEntries(
        fields.value.map((field) => {
          const value = values.value[field.key] ?? ''
          if (!value.trim()) return [field.key, null]
          return [
            field.key,
            usedOf(field.previous, value) === null ? t('utilitiesScreen.readings.belowPrevious') : null,
          ]
        }),
      ),
    { resetOn: open },
  )

  /** The month's stored reading of a field, to correct it rather than add a second one. */
  function storedId(field: MeterField): string | null {
    const month = trendOf(field.item.id)?.months.find((entry) => entry.period === props.period)
    return month?.readings.filter((reading) => (reading.zone ?? null) === field.zone).at(-1)?.id ?? null
  }
  const changed = computed(() =>
    fields.value.filter((field) => (values.value[field.key] ?? '').trim() && values.value[field.key] !== field.stored),
  )

  const save = useMutation({
    mutationFn: async () => {
      for (const field of changed.value) {
        const value = values.value[field.key].trim()
        const id = field.stored === null ? null : storedId(field)
        if (id)
          await call('update_meter_reading', {
            input: { id, value, period: props.period, day: null } satisfies UpdateMeterReadingInput,
          })
        else
          await call('add_meter_reading', {
            input: {
              item_id: field.item.id,
              value,
              period: props.period,
              day: null,
              zone: field.zone,
            } satisfies MeterReadingInput,
          })
      }
      return changed.value.length
    },
    onSuccess: () => {
      for (const queryKey of [['utility-trend'], ['utility-bill'], ['utilities'], ...PLANNING_KEYS])
        void queryClient.invalidateQueries({ queryKey })
      open.value = false
    },
    meta: { error: 'utilities.readingFailed', success: 'utilitiesScreen.readings.saved' },
  })

  return { bill, fields, values, amountOf, aboveUsual, total, currency, form, save }
}

export type MeterReadings = ReturnType<typeof useMeterReadings>
