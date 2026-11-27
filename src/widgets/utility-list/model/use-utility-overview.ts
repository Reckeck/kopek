import { type MaybeRefOrGetter, computed, toValue } from 'vue'
import { useQueries, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { useStoreTree } from '@/shared/api/queries'
import { keepPreviousFor } from '@/shared/lib/query'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { billDueDate, billPeriodOf } from '@/shared/lib/utility-period'

import { meterRowOf, splitItems } from '../lib/utility-rows'

/**
 * The property whose bills are shown: the one asked for (`?property=`), else the
 * first property with an active bill item. Empty while loading or with none.
 */
export function useUtilityProperty(asked?: MaybeRefOrGetter<string | undefined>) {
  const tree = useStoreTree()
  const items = useQuery({ queryKey: ['utilities'], queryFn: () => call<UtilityItem[]>('list_utility_items') })
  const properties = computed(() => {
    const withBills = new Set((items.data.value ?? []).filter((item) => item.active).map((item) => item.property_id))
    return flattenStoreTree(tree.data.value ?? [])
      .map((node) => node.store)
      .filter((store) => store.kind === 'property' && !store.archived && withBills.has(store.id))
  })
  const property = computed(() => {
    const wanted = toValue(asked)
    return properties.value.find((store) => store.id === wanted) ?? properties.value[0] ?? null
  })
  /** Any property at all: where a first item goes when none has bills yet. */
  const anyProperty = computed(
    () =>
      flattenStoreTree(tree.data.value ?? []).find((node) => node.store.kind === 'property' && !node.store.archived)
        ?.store ?? null,
  )
  const pending = computed(() => tree.isPending.value || items.isPending.value)
  return { tree, items, properties, property, anyProperty, pending }
}

/**
 * Everything the utilities cards read for one property: its active items split into
 * meters and the rest, each meter's month, and the bill of the month before today
 * (paid in this month for the last one), with its due day.
 */
export function useUtilityOverview(asked?: MaybeRefOrGetter<string | undefined>) {
  const { tree, items, property } = useUtilityProperty(asked)
  const propertyId = computed(() => property.value?.id ?? '')
  const period = billPeriodOf(new Date())

  const own = computed(() => (items.data.value ?? []).filter((item) => item.property_id === propertyId.value))
  const split = computed(() => splitItems(own.value))
  const trends = useQueries({
    queries: computed(() =>
      split.value.meters.map((item) => ({
        queryKey: ['utility-trend', item.id],
        queryFn: () => call<UtilityTrend>('get_meter_trend', { itemId: item.id }),
      })),
    ),
  })
  const meters = computed(() =>
    split.value.meters.map((item, index) => meterRowOf(item, trends.value[index]?.data, period)),
  )

  const bill = useQuery({
    queryKey: computed(() => ['utility-bill', propertyId.value, period]),
    queryFn: () => call<UtilityBill>('get_utility_bill', { propertyId: propertyId.value, period }),
    enabled: computed(() => Boolean(propertyId.value)),
    placeholderData: keepPreviousFor(propertyId),
  })
  const due = computed(() => billDueDate(period, bill.data.value?.pay_day ?? null))
  /** Nothing of the bill is left to pay: every counted line already has its payment. */
  const paid = computed(() => {
    const lines = bill.data.value?.lines ?? []
    return lines.length > 0 && lines.every((line) => Number(line.paid) > 0 || automatedLine(line))
  })
  const currency = computed(() => own.value[0]?.currency ?? '')
  const pending = computed(() => tree.isPending.value || items.isPending.value)

  return {
    property,
    propertyId,
    period,
    own,
    meters,
    fixed: computed(() => split.value.fixed),
    bill,
    due,
    paid,
    currency,
    pending,
    items,
  }
}

/** Rent an automation pays: it never sits in the bill to pay by hand. */
export const automatedLine = (line: UtilityBillLine) =>
  'housing' in line.item.kind && Boolean(line.item.kind.housing.automation_id)

export type UtilityOverview = ReturnType<typeof useUtilityOverview>
