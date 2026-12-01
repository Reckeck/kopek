<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { type EventTab, tabOf } from './lib/event-tab'
import type { TransferRow } from './lib/event-rows'
import { shareEvent } from './model/use-share-event'
import { useSharedEvent } from './model/use-shared-event'
import EventBody from './ui/EventBody.vue'
import EventPeopleDialog from './ui/EventPeopleDialog.vue'
import EventSummary from './ui/EventSummary.vue'
import PayShareDialog from './ui/PayShareDialog.vue'
import PlanItemDialog from './ui/PlanItemDialog.vue'
import PurchaseDialog from './ui/PurchaseDialog.vue'
import SettleDialog from './ui/SettleDialog.vue'

/**
 * A shared event (phone 850508, dark 852362, desktop 852491): «Покупки / Кто кому / План» in `?tab=`, «Итог»
 * (858899) in `?view=summary`, and the sheets they open — a purchase (850764), a payment (851388), closing the event
 * (851634), an item of the plan and the people with their totals.
 */
const route = useRoute()
const router = useRouter()
const id = computed(() => String(route.params.id ?? ''))
const data = useSharedEvent(id)

const tab = computed<EventTab>({
  get: () => tabOf(route.query.tab),
  set: (value) => void router.replace({ query: { ...route.query, tab: value === 'purchases' ? undefined : value } }),
})
const summary = computed(() => route.query.view === 'summary')

const purchase = reactive({ open: false, itemId: '' })
const pay = reactive<{ open: boolean; row: TransferRow | null }>({ open: false, row: null })
const settle = ref(false)
const plan = ref(false)
const people = ref(false)

const openPurchase = (itemId: string) => Object.assign(purchase, { open: true, itemId })
const openPay = (row: TransferRow) => Object.assign(pay, { open: true, row })
function share() {
  if (data.event.value) void shareEvent(data.event.value.id)
}
</script>

<template>
  <div data-event-page>
    <EventSummary v-if="summary" :data="data" @settle="settle = true" />
    <EventBody
      v-else
      v-model:tab="tab"
      :data="data"
      @add="openPurchase('')"
      @open="openPurchase"
      @buy="openPurchase"
      @pay="openPay"
      @settle="settle = true"
      @share="share"
      @plan="plan = true"
      @people="people = true"
    />
    <PurchaseDialog v-model:open="purchase.open" :data="data" :item-id="purchase.itemId" />
    <PayShareDialog v-model:open="pay.open" :data="data" :row="pay.row" />
    <SettleDialog v-model:open="settle" :data="data" @pay="openPay" />
    <PlanItemDialog v-model:open="plan" :data="data" />
    <EventPeopleDialog v-model:open="people" :data="data" />
  </div>
</template>
