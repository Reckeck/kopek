<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Plus, Upload } from 'lucide-vue-next'

import { useIsPhone } from '@/shared/lib/phone'
import { Button } from '@/shared/ui/button'
import { PageColumn } from '@/shared/ui/page-container'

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
 * The event's three tabs (phone 850508, 851216, 850637; desktop 852491, 1012525, 1011880). The desktop reads in one
 * column too (owner 27.11, Q26; the boards' second column joins the flow): the hero, who owes with «Рассчитаться /
 * Поделиться», the tabs, then «Покупки» with «Кто кому», «Кто кому» with «Доли», or «План» with its totals.
 */
const tab = defineModel<EventTab>('tab', { required: true })
const props = defineProps<{ data: SharedEventData }>()
const emit = defineEmits<{ add: []; open: [itemId: string]; buy: [itemId: string]; pay: [row: TransferRow]; settle: []; share: []; plan: []; people: [] }>()
const { t } = useI18n()
const isPhone = useIsPhone()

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
      <EventShares :data="props.data" @edit="emit('people')" />
    </template>
    <template v-else>
      <EventPlan :data="props.data" @buy="emit('buy', $event)" @open="emit('open', $event)" @add="emit('plan')" />
      <EventPlanTotals :data="props.data" />
    </template>
  </div>
  <!-- A desktop: one column (owner 27.11, Q26) — hero → owed + actions → tabs → the tab → what goes with it. -->
  <PageColumn v-else data-event-body="desktop">
    <EventHero v-if="tab === 'purchases'" :data="props.data" />
    <template v-if="tab !== 'plan'">
      <EventOwed :data="props.data" :short="tab === 'purchases'" />
      <div class="flex gap-2" data-event-actions>
        <Button class="h-11 flex-1 text-base" data-event-settle @click="emit('settle')">{{ t('eventScreen.settleAction') }}</Button>
        <Button variant="outline" class="h-11 bg-card px-5 text-base" data-event-share @click="emit('share')"><Upload class="size-5" />{{ t('eventScreen.share') }}</Button>
      </div>
    </template>
    <div class="flex items-center gap-3">
      <div class="min-w-0 flex-1"><EventTabs v-model="tab" /></div>
      <Button v-if="tab === 'purchases'" class="h-9 shrink-0" data-event-add @click="emit('add')"><Plus class="size-5" />{{ t('eventScreen.addPurchase') }}</Button>
    </div>
    <template v-if="tab === 'purchases'">
      <EventPurchases :data="props.data" @open="emit('open', $event)" @add="emit('add')" />
      <EventTransfers :data="props.data" @pay="emit('pay', $event)" />
    </template>
    <template v-else-if="tab === 'balances'">
      <EventTransfers :data="props.data" @pay="emit('pay', $event)" />
      <EventShares :data="props.data" @edit="emit('people')" />
    </template>
    <template v-else>
      <EventPlan :data="props.data" @buy="emit('buy', $event)" @open="emit('open', $event)" @add="emit('plan')" />
      <EventPlanTotals :data="props.data" />
    </template>
  </PageColumn>
</template>
