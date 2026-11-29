import { type Ref, computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { useStoreTree } from '@/shared/api/queries'
import { required, useFormValidation } from '@/shared/lib/form'
import { LEDGER_KEYS, PLANNING_KEYS } from '@/shared/lib/planning'
import { flattenStoreTree } from '@/shared/lib/store-tree'

import type { BillRow, UtilityBillDialogProps } from '../utility-bill.types'
import { payable } from './line-note'

/**
 * «Счёт за октябрь» (boards 482759, 1029666): the month's lines ticked when they can be paid, the period with the day
 * the meters were read, the total of the ticked ones, the wallet and the one button that books them.
 */
export function useUtilityBill(props: UtilityBillDialogProps, open: Ref<boolean>) {
  const { t } = useI18n()
  const queryClient = useQueryClient()

  const period = ref(props.period)
  watch(open, (isOpen) => {
    if (isOpen) period.value = props.period
  })
  const bill = useQuery({
    // no placeholder: a watcher fills the rows from this month's data
    queryKey: computed(() => ['utility-bill', props.propertyId, period.value]),
    queryFn: () => call<UtilityBill>('get_utility_bill', { propertyId: props.propertyId, period: period.value }),
    enabled: computed(() => open.value && Boolean(props.propertyId)),
  })
  const automations = useQuery({
    queryKey: ['automations'],
    queryFn: () => call<Automation[]>('list_automations'),
    enabled: open,
  })
  const automationName = (line: UtilityBillLine) => {
    const id = 'housing' in line.item.kind ? line.item.kind.housing.automation_id : null
    return automations.data.value?.find((entry) => entry.id === id)?.name ?? null
  }

  /** The day the month's meters were read, from the meters' trends: «показания 16 ноября». */
  const meters = computed(() =>
    (bill.data.value?.lines ?? []).filter((line) => 'metered' in line.item.kind).map((line) => line.item),
  )
  const trends = useQueries({
    queries: computed(() =>
      meters.value.map((item) => ({
        queryKey: ['utility-trend', item.id],
        queryFn: () => call<UtilityTrend>('get_meter_trend', { itemId: item.id }),
        enabled: open.value,
      })),
    ),
  })
  const readAt = computed(() => {
    const stamps = trends.value.flatMap(
      (trend) =>
        trend.data?.months
          .find((month) => month.period === period.value)
          ?.readings.map((reading) => reading.recorded_at) ?? [],
    )
    return stamps.sort().at(-1) ?? null
  })

  const tree = useStoreTree(open)
  const wallets = computed(() =>
    flattenStoreTree(tree.data.value ?? []).filter(
      (node) => !node.store.archived && (node.store.kind === 'bank' || node.store.kind === 'cash'),
    ),
  )
  const storeId = ref('')
  const rows = ref<BillRow[]>([])
  watch(
    () => bill.data.value,
    (data) => {
      if (!data) return
      rows.value = data.lines.map((line) => ({ line, include: payable(line) }))
      if (storeId.value) return
      const own = data.lines.map((line) => line.item.store_id).find(Boolean)
      storeId.value =
        own ??
        wallets.value.find((node) => node.store.purpose === 'everyday')?.store.id ??
        wallets.value[0]?.store.id ??
        ''
    },
    { immediate: true },
  )

  const chosen = computed(() => rows.value.filter((row) => row.include && payable(row.line)))
  const total = computed(() => chosen.value.reduce((sum, row) => sum + Number(row.line.amount ?? 0), 0))
  const currency = computed(() => bill.data.value?.lines[0]?.item.currency ?? '')
  const form = useFormValidation(
    () => ({
      store: required(storeId.value, 'pick'),
      lines: chosen.value.length ? null : t('validation.billLines'),
    }),
    { resetOn: open },
  )

  const pay = useMutation({
    mutationFn: () =>
      call<Transaction[]>('pay_utility_bill', {
        input: {
          property_id: props.propertyId,
          period: period.value,
          store_id: storeId.value,
          timestamp: new Date().toISOString(),
          lines: chosen.value.map((row) => ({
            item_id: row.line.item.id,
            amount: row.line.amount ?? '0',
            reading: null,
            reading_day: null,
            zone_readings: [],
          })),
        } satisfies PayUtilityBillInput,
      }),
    onSuccess: () => {
      for (const queryKey of [...LEDGER_KEYS, ...PLANNING_KEYS, ['utility-trend'], ['utility-bill'], ['utilities']])
        void queryClient.invalidateQueries({ queryKey })
      open.value = false
    },
    meta: {
      error: 'utilityBill.failed',
      success: (data) => t('utilityBill.paid', { count: (data as Transaction[]).length }),
    },
  })

  return { period, bill, rows, readAt, wallets, storeId, total, currency, form, pay, automationName }
}
