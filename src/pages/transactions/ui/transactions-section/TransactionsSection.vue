<script setup lang="ts">
import { computed, onScopeDispose, provide, watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterView, useRoute } from 'vue-router'
import { useMediaQuery } from '@vueuse/core'

import { TxCardPanel } from '@/widgets/tx-card'
import { useEntityNav } from '@/shared/lib/entity-link'
import { txCardInline } from '@/shared/lib/tx-details'

import { useIsPhone } from '@/shared/lib/phone'
import { RouteTabs } from '@/shared/ui/route-tabs'

import { OPS_ASIDE_ID, OPS_DAY_ASIDE_ID, OPS_TOOLBAR, OPS_TOOLBAR_ID, opsSwitchHidden } from './ops-toolbar'

/**
 * «Operations»: the list and the spending calendar as a segmented switch (boards 438602, 375046); the
 * phone's list has none (board 437738): its search row leads to the calendar. Bonuses and the crypto
 * module's operations have no board: the list's filter dialog leads to them.
 * The page under it puts its own filter and export into the row beside the switch.
 * On a wide window the list's operation card is a column beside it, from the toolbar down (board 438825).
 */
const { t } = useI18n()
const route = useRoute()
const phone = useIsPhone()
provide(OPS_TOOLBAR, true)

const nav = useEntityNav()
const wide = useMediaQuery('(min-width: 1024px)')
const inline = computed(() => wide.value && route.name === 'transactions')
watchEffect(() => {
  txCardInline.value = inline.value
})
onScopeDispose(() => {
  txCardInline.value = false
})
/** A wide window's calendar: the chosen day's panel is a column from the switch's row down, only while a day is open. */
const dayAside = computed(() => wide.value && route.name === 'transactions-calendar')
const cardId = computed(() => (inline.value && nav.top.value?.kind === 'tx' ? nav.top.value.id : null))

/** The day screen (board 409200) has no switch: it is reached from the calendar and goes back there. */
const switchShown = computed(
  () => !(phone.value && route.name === 'transactions') && route.name !== 'transactions-day' && !opsSwitchHidden.value,
)

const tabs = computed(() => [
  { name: 'transactions', label: t('transactions.tab.list') },
  { name: 'transactions-calendar', label: t('transactions.tab.calendar') },
])
</script>

<template>
  <div class="flex items-start gap-6">
    <div class="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] gap-4 @container">
      <!-- The day screen has neither switch nor toolbar: its card starts under the top bar (boards 409200, 1061174). -->
      <div v-if="route.name !== 'transactions-day'" class="flex flex-wrap items-center gap-3">
        <!-- On a phone the switch fills the row; the calendar's month joins it when both fit, else wraps under it. -->
        <div v-if="switchShown" class="flex-1 basis-56 md:w-fit md:max-w-full md:flex-none md:basis-auto" data-tour="section-tabs">
          <RouteTabs :tabs="tabs" look="segmented" />
        </div>
        <!-- A list narrowed by an open card (1280 px): the filters take a row of their own under the switch instead of
             breaking into a ragged second line (owner, 27.11). -->
        <div :id="OPS_TOOLBAR_ID" class="flex min-w-0 flex-1 items-center gap-3 empty:hidden max-md:basis-auto @max-[46rem]:basis-full" />
      </div>
      <div class="min-w-0" data-tour="section-content"><RouterView /></div>
    </div>
    <!-- From the toolbar to the window's bottom edge, whatever the list's length (board 438825). -->
    <!-- A result's «Выборка» (board 409535): the same column, under the card when one is open. -->
    <div v-if="dayAside" :id="OPS_DAY_ASIDE_ID" class="grid shrink-0 grid-cols-[minmax(0,1fr)] gap-6 empty:hidden lg:w-100" />
    <div v-if="inline" v-show="!cardId" :id="OPS_ASIDE_ID" class="shrink-0 empty:hidden lg:w-95" />
    <TxCardPanel
      v-if="cardId"
      :tx-id="cardId"
      class="sticky top-0 h-[calc(100dvh-7rem-var(--safe-top,0px)-var(--safe-bottom,0px))] shrink-0 lg:w-95"
      @close="nav.back()"
    />
  </div>
</template>
