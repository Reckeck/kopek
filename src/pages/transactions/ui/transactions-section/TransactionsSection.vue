<script setup lang="ts">
import { computed, provide } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterView, useRoute } from 'vue-router'

import { useIsPhone } from '@/shared/lib/phone'
import { RouteTabs } from '@/shared/ui/route-tabs'

import { OPS_TOOLBAR, OPS_TOOLBAR_ID } from './ops-toolbar'

/**
 * «Operations»: the list and the spending calendar as a segmented switch (boards 438602, 375046); the
 * phone's list has none (board 437738): its search row leads to the calendar. Bonuses and the crypto
 * module's operations have no board: the list's filter dialog leads to them.
 * The page under it puts its own filter and export into the row beside the switch.
 */
const { t } = useI18n()
const route = useRoute()
const phone = useIsPhone()
provide(OPS_TOOLBAR, true)

const switchShown = computed(() => !(phone.value && route.name === 'transactions'))

const tabs = computed(() => [
  { name: 'transactions', label: t('transactions.tab.list') },
  { name: 'transactions-calendar', label: t('transactions.tab.calendar') },
])
</script>

<template>
  <div class="grid grid-cols-[minmax(0,1fr)] gap-4 @container">
    <div class="flex flex-wrap items-center gap-3">
      <!-- On a phone the switch fills the row; the calendar's month joins it when both fit, else wraps under it. -->
      <div v-if="switchShown" class="flex-1 basis-56 md:w-fit md:max-w-full md:flex-none md:basis-auto" data-tour="section-tabs">
        <RouteTabs :tabs="tabs" look="segmented" />
      </div>
      <div :id="OPS_TOOLBAR_ID" class="flex min-w-0 flex-1 items-center gap-3 empty:hidden max-md:basis-auto" />
    </div>
    <div class="min-w-0" data-tour="section-content"><RouterView /></div>
  </div>
</template>
