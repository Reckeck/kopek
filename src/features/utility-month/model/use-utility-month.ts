import { type Ref, computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { keepPreviousData, useQueries, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { useStoreTree } from '@/shared/api/queries'
import { required, useFormValidation } from '@/shared/lib/form'
import { localDate } from '@/shared/lib/planning'
import { flattenStoreTree } from '@/shared/lib/store-tree'

import { lastMonths, monthStatus, totalOf } from '../lib/month-calc'
import type { UtilityMonthDialogProps } from '../utility-month.types'
import { useMonthRows } from './use-month-rows'
import { useMonthSave } from './use-month-save'

/**
 * The month sheet (mockup U3): the chips of the last six months with their state, the home's items of the chosen
 * month as rows, the date, the wallet and the two ways out — readings only, or the payments with their readings.
 */
export function useUtilityMonth(props: UtilityMonthDialogProps, open: Ref<boolean>) {
  const { t } = useI18n()
  const period = ref(props.period)
  const months = computed(() => lastMonths(props.period))
  const pickedDate = ref<string | null>(null)
  const storeId = ref('')

  const bills = useQueries({
    queries: computed(() =>
      months.value.map((month) => ({
        queryKey: ['utility-bill', props.propertyId, month],
        queryFn: () => call<UtilityBill>('get_utility_bill', { propertyId: props.propertyId, period: month }),
        enabled: open.value && Boolean(props.propertyId),
        placeholderData: keepPreviousData,
      })),
    ),
  })
  const bill = computed(() => bills.value[months.value.indexOf(period.value)]?.data)
  const statuses = computed(() =>
    months.value.map((month, index) => ({ month, status: monthStatus(bills.value[index]?.data) })),
  )

  const itemIds = computed(() => (bill.value?.lines ?? []).map((line) => line.item.id))
  const trendQueries = useQueries({
    queries: computed(() =>
      itemIds.value.map((itemId) => ({
        queryKey: ['utility-trend', itemId],
        queryFn: () => call<UtilityTrend>('get_meter_trend', { itemId }),
        enabled: open.value,
        placeholderData: keepPreviousData,
      })),
    ),
  })
  const trends = computed(
    () => new Map(itemIds.value.map((itemId, index) => [itemId, trendQueries.value[index]?.data])),
  )

  const automations = useQuery({
    queryKey: ['automations'],
    queryFn: () => call<Automation[]>('list_automations'),
    enabled: open,
  })
  const automationName = (line: UtilityBillLine) => {
    const id = 'housing' in line.item.kind ? line.item.kind.housing.automation_id : null
    return automations.data.value?.find((entry) => entry.id === id)?.name ?? null
  }

  const tree = useStoreTree(open)
  const nodes = computed(() => flattenStoreTree(tree.data.value ?? []))
  const wallets = computed(() =>
    nodes.value.filter((node) => !node.store.archived && (node.store.kind === 'bank' || node.store.kind === 'cash')),
  )
  const storeName = (id: string) => nodes.value.find((node) => node.store.id === id)?.store.name ?? ''
  watch(
    bill,
    (data) => {
      if (!data || storeId.value) return
      const own = data.lines.map((line) => line.item.store_id).find(Boolean)
      storeId.value =
        own ??
        wallets.value.find((node) => node.store.purpose === 'everyday')?.store.id ??
        wallets.value[0]?.store.id ??
        ''
    },
    { immediate: true },
  )

  const state = useMonthRows(bill, trends, period, open)
  const today = localDate(new Date())
  const date = computed({
    get: () => pickedDate.value ?? today,
    set: (value: string) => (pickedDate.value = value),
  })
  const currency = computed(() => bill.value?.lines[0]?.item.currency ?? '')
  const total = computed(() => totalOf(state.chosen.value.map((row) => row.amount)))

  const clear = () => {
    state.reset()
    pickedDate.value = null
  }
  watch(period, clear)
  watch(open, (isOpen) => {
    if (!isOpen) return
    period.value = props.period
    clear()
  })

  const save = useMonthSave({ props, period, date, storeId, state, trends })
  /** What the pressed button needs: paying wants a ticked row and a wallet, saving readings only valid readings. */
  const goal = ref<'pay' | 'readings'>('pay')
  const form = useFormValidation(
    () => ({
      ...save.readingErrors.value,
      store: goal.value === 'pay' && state.chosen.value.length ? required(storeId.value, 'pick') : null,
      lines: goal.value === 'pay' && !state.chosen.value.length ? t('validation.billLines') : null,
    }),
    { resetOn: open },
  )
  const submit = (kind: 'pay' | 'readings', event: Event) => {
    goal.value = kind
    form.submit(kind === 'pay' ? save.pay.mutate : save.saveOnly.mutate, event)
  }

  return {
    period,
    months,
    statuses,
    bill,
    state,
    date,
    storeId,
    wallets,
    nodes,
    storeName,
    currency,
    total,
    form,
    submit,
    automationName,
    ...save,
  }
}
