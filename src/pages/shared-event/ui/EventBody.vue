<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Plus, Upload } from 'lucide-vue-next'

import { useIsPhone } from '@/shared/lib/phone'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'

import type { EventTab } from '../lib/event-tab'
import type { TransferRow } from '../lib/event-rows'
import type { SharedEventData } from '../model/use-shared-event'
import EventHero from './EventHero.vue'
import EventOwed from './EventOwed.vue'
import EventPlan from './EventPlan.vue'
import EventPlanTotals from './EventPlanTotals.vue'
import EventPurchases from './EventPurchases.vue'
import EventShares from './EventShares.vue'
import EventTabs from './EventTabs.vue'
import EventTransfers from './EventTransfers.vue'

/**
 * The event's three tabs, on a phone one column (boards 850508, 851216, 850637) and on a desktop two (852491, 1012525,
 * 1011880): «Покупки» with «Кто кому» and «Рассчитаться / Поделиться» beside it, «Кто кому» with «Доли» beside it,
 * «План» with its totals beside it.
 */
const tab = defineModel<EventTab>('tab', { required: true })
const props = defineProps<{ data: SharedEventData }>()
const emit = defineEmits<{ add: []; open: [itemId: string]; buy: [itemId: string]; pay: [row: TransferRow]; settle: []; share: []; plan: [] }>()
const { t } = useI18n()
const isPhone = useIsPhone()

const TWO = 'grid items-start gap-6'
const COLUMN = 'grid min-w-0 content-start gap-4 md:gap-6'
</script>

<template>
  <!-- A phone: one column per tab. -->
  <div v-if="isPhone" :class="COLUMN" data-event-body="phone">
    <EventHero v-if="tab === 'purchases'" :data="props.data" />
    <EventTabs v-model="tab" />
    <template v-if="tab === 'purchases'">
      <EventPurchases :data="props.data" @open="emit('open', $event)" @add="emit('add')" />
      <div class="grid grid-cols-2 gap-2" data-event-actions>
        <Button class="h-11 text-base" data-event-add @click="emit('add')"><Plus class="size-5" />{{ t('eventScreen.purchaseShort') }}</Button>
        <Button variant="outline" class="h-11 bg-card text-base" data-event-settle @click="emit('settle')">{{ t('eventScreen.settleAction') }}</Button>
      </div>
    </template>
    <template v-else-if="tab === 'balances'">
      <EventOwed :data="props.data" />
      <EventTransfers :data="props.data" @pay="emit('pay', $event)" />
      <EventShares :data="props.data" />
    </template>
    <template v-else>
      <EventPlan :data="props.data" @buy="emit('buy', $event)" @open="emit('open', $event)" @add="emit('plan')" />
      <EventPlanTotals :data="props.data" />
    </template>
  </div>
  <!-- A desktop: the tab on the left, what goes with it on the right. -->
  <div v-else :class="cn(TWO, tab === 'purchases' ? 'grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]' : 'grid-cols-2')" data-event-body="desktop">
    <div :class="COLUMN">
      <EventHero v-if="tab === 'purchases'" :data="props.data" />
      <div class="flex items-center gap-3">
        <div class="min-w-0 flex-1"><EventTabs v-model="tab" /></div>
        <Button v-if="tab === 'purchases'" class="h-9 shrink-0" data-event-add @click="emit('add')"><Plus class="size-5" />{{ t('eventScreen.addPurchase') }}</Button>
      </div>
      <EventPurchases v-if="tab === 'purchases'" :data="props.data" @open="emit('open', $event)" @add="emit('add')" />
      <template v-else-if="tab === 'balances'">
        <EventOwed :data="props.data" />
        <EventTransfers :data="props.data" @pay="emit('pay', $event)" />
      </template>
      <EventPlan v-else :data="props.data" @buy="emit('buy', $event)" @open="emit('open', $event)" @add="emit('plan')" />
    </div>
    <div :class="COLUMN">
      <template v-if="tab === 'purchases'">
        <EventOwed :data="props.data" short />
        <EventTransfers :data="props.data" @pay="emit('pay', $event)" />
      </template>
      <EventShares v-else-if="tab === 'balances'" :data="props.data" />
      <EventPlanTotals v-else :data="props.data" />
      <div v-if="tab !== 'plan'" class="flex gap-2" data-event-actions>
        <Button class="h-11 flex-1 text-base" data-event-settle @click="emit('settle')">{{ t('eventScreen.settleAction') }}</Button>
        <Button variant="outline" class="h-11 bg-card px-5 text-base" data-event-share @click="emit('share')"><Upload class="size-5" />{{ t('eventScreen.share') }}</Button>
      </div>
    </div>
  </div>
</template>
