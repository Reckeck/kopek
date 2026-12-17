import { type MaybeRefOrGetter, computed, toValue } from 'vue'
import { useQueries, useQuery } from '@tanstack/vue-query'

import { useConversions } from '@/entities/currency'
import { call } from '@/shared/api/ipc'
import { currentPeriodOf } from '@/shared/lib/utility-period'

import { type ItemSeries, averageOf, monthBars, monthsUpTo } from '../lib/utility-months'

/**
 * «По месяцам» of one property (every one when none is given): the twelve months up to the bill month, each against
 * the same month a year ago, and their average. The chart speaks the currency most items are in; an item in another
 * one is converted at the cached rate, and left off only while the rate is unknown.
 */
export function useUtilityMonths(propertyId: MaybeRefOrGetter<string | undefined>, count = 12) {
  const items = useQuery({ queryKey: ['utilities'], queryFn: () => call<UtilityItem[]>('list_utility_items') })
  const own = computed(() => {
    const wanted = toValue(propertyId)
    return (items.data.value ?? []).filter((item) => item.active && (!wanted || item.property_id === wanted))
  })
  const trends = useQueries({
    queries: computed(() =>
      own.value.map((item) => ({
        queryKey: ['utility-trend', item.id],
        queryFn: () => call<UtilityTrend>('get_meter_trend', { itemId: item.id }),
      })),
    ),
  })
  const currency = computed(() => {
    const counts = new Map<string, number>()
    for (const item of own.value) counts.set(item.currency, (counts.get(item.currency) ?? 0) + 1)
    return [...counts.entries()].sort((left, right) => right[1] - left[1])[0]?.[0] ?? ''
  })
  const conversions = useConversions(computed(() => own.value.some((item) => item.currency !== currency.value)))

  const series = computed<ItemSeries[]>(() =>
    own.value.flatMap((item, index) => {
      const factor = item.currency === currency.value ? 1 : conversions.convertTo(1, item.currency, currency.value)
      if (factor === null) return []
      const months = trends.value[index]?.data?.months ?? []
      return [
        { name: item.name, byPeriod: new Map(months.map((month) => [month.period, Number(month.amount) * factor])) },
      ]
    }),
  )
  const periods = monthsUpTo(currentPeriodOf(new Date()), count)
  const bars = computed(() => monthBars(series.value, periods))
  const average = computed(() => averageOf(bars.value))
  const pending = computed(() => items.isPending.value || trends.value.some((trend) => trend.isPending))

  return { items, own, bars, average, currency, pending }
}
