<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQuery } from '@tanstack/vue-query'

import { RentMoveDialog } from '@/features/rent-move'
import { UtilityBackfillDialog } from '@/features/utility-backfill'
import { FormulaAuditDialog } from '@/features/utility-formula-audit'
import { UtilityMonthDialog, useDefaultBillMonth } from '@/features/utility-month'
import { BackdateUtilityDialog, RentDialog, UtilityDialog } from '@/features/utility-edit'
import { call } from '@/shared/api/ipc'
import { useStoreTree } from '@/shared/api/queries'
import { useHeldWhileClosed } from '@/shared/lib/close-reset'

import UtilityHistoryDialog from './UtilityHistoryDialog.vue'

/**
 * The sheets of «Коммунальные» and of a home's page (Q74), opened by the address so «Назад» closes them: `?bill=1` the
 * month sheet (`?bill=YYYY-MM`: on that month), `?meter=1` the same sheet with the first reading focused (`?meter=YYYY-MM`
 * likewise), `?history=1` the meters' history, `?item=<id>` an item and `?item=new` a new one (`&kind=housing`: a rent),
 * `?backdate=<id>` an item's past months (Q93b). A rent — an item of kind housing, or a new one asked with
 * `&kind=housing` — opens the rent dialog (owner 07.12: one form of the rent), any other the item sheet.
 */
const props = defineProps<{ propertyId: string }>()
const route = useRoute()
const router = useRouter()
const { last: period, month: defaultMonth } = useDefaultBillMonth(() => props.propertyId)
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/

const without = (key: string) =>
  void router.replace({ query: { ...route.query, [key]: undefined, ...(key === 'item' ? { kind: undefined } : {}) } })
function flag(key: string) {
  return computed({
    get: () => route.query[key] !== undefined,
    set: (open: boolean) => {
      if (!open && route.query[key] !== undefined) without(key)
    },
  })
}
const meterOpen = flag('meter')
const billOpen = flag('bill')
/** One sheet for «Показания» and «Оплатить»: either address opens it, closing drops both. */
const monthOpen = computed({
  get: () => meterOpen.value || billOpen.value,
  set: (open: boolean) => {
    if (!open) void router.replace({ query: { ...route.query, meter: undefined, bill: undefined } })
  },
})
/** `?bill=2026-10` / `?meter=2026-10` open the sheet on that month; `=1` is the default month (the one before while it has a line to pay, else the current). */
const askedMonth = computed(() => {
  const value = route.query.bill ?? route.query.meter
  return typeof value === 'string' && MONTH.test(value) ? value : defaultMonth.value
})
const shownMonth = useHeldWhileClosed(monthOpen, askedMonth)
/** «Оформить переезд аренды» of the month sheet: the rent dialog opens over it. */
const rentMoveItem = ref<UtilityItem | null>(null)
const rentMoveOpen = ref(false)
function moveRent(rent: UtilityItem) {
  rentMoveItem.value = rent
  rentMoveOpen.value = true
}
/** «Сверка с формулой» of an item's sheet or of the month sheet: the audit opens over the month sheet, instead of the item's. */
const auditId = ref('')
const auditOpen = ref(false)
function audit(meter: UtilityItem, from: 'item' | 'month') {
  auditId.value = meter.id
  auditOpen.value = true
  if (from === 'item') itemOpen.value = false
}
/** «Посчитать показания по оплатам» of an item's sheet: the preview opens instead of the item's sheet. */
const backfillId = ref('')
const backfillOpen = ref(false)
function backfill(meter: UtilityItem) {
  backfillId.value = meter.id
  backfillOpen.value = true
  itemOpen.value = false
}
const historyOpen = flag('history')
const itemOpen = flag('item')

const items = useQuery({ queryKey: ['utilities'], queryFn: () => call<UtilityItem[]>('list_utility_items') })
const auditItem = computed(() => items.data.value?.find((entry) => entry.id === auditId.value) ?? null)
const itemId = computed(() => (typeof route.query.item === 'string' ? route.query.item : ''))
/** Closing drops `?item=`: the sliding dialog keeps its item instead of turning into a new one. */
const shownItemId = useHeldWhileClosed(itemOpen, itemId)
const backfillItem = computed(() => items.data.value?.find((entry) => entry.id === backfillId.value) ?? null)
const backdateOpen = flag('backdate')
const backdateId = useHeldWhileClosed(backdateOpen, computed(() => (typeof route.query.backdate === 'string' ? route.query.backdate : '')))
const backdateItem = computed(() => items.data.value?.find((entry) => entry.id === backdateId.value) ?? null)
/** `?kind=housing` (Q100b): a new item opened from a rented home starts as «Аренда». */
const newKind = computed(() => (route.query.kind === 'housing' ? 'housing' : null))
const item = computed(() => (shownItemId.value === 'new' ? null : (items.data.value?.find((entry) => entry.id === shownItemId.value) ?? null)))
/**
 * `?item=<id>` opens once the item is known (Q108): a sheet shown while the list loads was a blank new item, and
 * the item arriving then wrote over what had been typed. An id that is not in the fresh list opens as before.
 */
const itemReady = computed(() => itemOpen.value && (shownItemId.value === 'new' || item.value !== null || !items.isFetching.value))
const tree = useStoreTree()
const home = computed(() => tree.data.value?.find((node) => node.store.id === props.propertyId)?.store ?? null)
/** A rent has its own dialog: a saved housing item, or a new item asked as one. */
const isRent = computed(() => {
  if (!home.value) return false
  return item.value ? 'housing' in item.value.kind : shownItemId.value === 'new' && newKind.value === 'housing'
})
const close = (open: boolean) => {
  itemOpen.value = open
}
const itemSheetOpen = computed({ get: () => itemReady.value && !isRent.value, set: close })
const rentOpen = computed({ get: () => itemReady.value && isRent.value, set: close })
/** «За прошлые месяцы…» of the rent dialog: it gives way to the item's past months. */
const backdate = (rent: UtilityItem) => void router.replace({ query: { ...route.query, item: undefined, kind: undefined, backdate: rent.id } })
</script>

<template>
  <UtilityMonthDialog
    v-model:open="monthOpen"
    :property-id="props.propertyId"
    :period="period"
    :initial="shownMonth"
    :focus-reading="meterOpen"
    @rent-move="moveRent"
    @audit="(meter) => audit(meter, 'month')"
  />
  <FormulaAuditDialog v-model:open="auditOpen" :item="auditItem" />
  <UtilityBackfillDialog v-model:open="backfillOpen" :item="backfillItem" />
  <RentMoveDialog v-model:open="rentMoveOpen" :item="rentMoveItem" />
  <UtilityHistoryDialog v-model:open="historyOpen" :property-id="props.propertyId" />
  <UtilityDialog v-model:open="itemSheetOpen" :item="item" :property-id="props.propertyId" :kind="newKind" @audit="(meter) => audit(meter, 'item')" @backfill="backfill" />
  <RentDialog v-if="home" v-model:open="rentOpen" :home="home" :item="item" @backdate="backdate" />
  <BackdateUtilityDialog v-model:open="backdateOpen" :item="backdateItem" />
</template>
