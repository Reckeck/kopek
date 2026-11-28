<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQuery } from '@tanstack/vue-query'

import { MeterReadingsDialog } from '@/features/meter-reading'
import { UtilityBillDialog } from '@/features/utility-bill'
import { UtilityDialog } from '@/features/utility-edit'
import { call } from '@/shared/api/ipc'
import { useHeldWhileClosed } from '@/shared/lib/close-reset'
import { billPeriodOf } from '@/shared/lib/utility-period'

import UtilityHistoryDialog from './UtilityHistoryDialog.vue'

/**
 * The sheets of «Коммунальные» and of a home's page (Q74), opened by the address so «Назад» closes them: `?meter=1` the readings, `?bill=1` the
 * bill, `?history=1` the meters' history, `?item=<id>` an item and `?item=new` a new one.
 */
const props = defineProps<{ propertyId: string }>()
const route = useRoute()
const router = useRouter()
const period = billPeriodOf(new Date())

const without = (key: string) => void router.replace({ query: { ...route.query, [key]: undefined } })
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
const historyOpen = flag('history')
const itemOpen = flag('item')

const items = useQuery({ queryKey: ['utilities'], queryFn: () => call<UtilityItem[]>('list_utility_items') })
const itemId = computed(() => (typeof route.query.item === 'string' ? route.query.item : ''))
/** Closing drops `?item=`: the sliding dialog keeps its item instead of turning into a new one. */
const shownItemId = useHeldWhileClosed(itemOpen, itemId)
const item = computed(() => (shownItemId.value === 'new' ? null : (items.data.value?.find((entry) => entry.id === shownItemId.value) ?? null)))
</script>

<template>
  <MeterReadingsDialog v-model:open="meterOpen" :property-id="props.propertyId" :period="period" />
  <UtilityBillDialog v-model:open="billOpen" :property-id="props.propertyId" :period="period" />
  <UtilityHistoryDialog v-model:open="historyOpen" :property-id="props.propertyId" />
  <UtilityDialog v-model:open="itemOpen" :item="item" :property-id="props.propertyId" />
</template>
