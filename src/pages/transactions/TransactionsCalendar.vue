<script setup lang="ts">
import { inject } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMediaQuery } from '@vueuse/core'

import { OperationsFeed } from '@/widgets/operations-feed'
import { SpendingCalendar } from '@/widgets/spending-calendar'

import { sharedTxFilter } from './tx-filter.state'
import { OPS_DAY_ASIDE_ID, OPS_TOOLBAR } from './ui/transactions-section'

/**
 * The calendar view (board 375046, one reading column, owner 27.11): the calendar and «Впереди» in the column; on a
 * wide window the chosen day opens in the section's panel on the right, from the switch's row down.
 */
const { t } = useI18n()
const inSection = inject(OPS_TOOLBAR, false)
const wide = useMediaQuery('(min-width: 1024px)')
</script>

<template>
  <SpendingCalendar :filter="sharedTxFilter" :aside="inSection && wide ? OPS_DAY_ASIDE_ID : undefined">
    <!-- The chosen day's operations: the feed cut to the day; a row's card takes the day panel's place. -->
    <template #day-operations="{ date }">
      <OperationsFeed
        bare
        :title="t('dayScreen.ops')"
        :locked="{ from: date, to: date }"
        :rows="10"
        purchases
        :dated="false"
        :totals="false"
        counted
        :empty-title="t('calendar.dayEmpty')"
      />
    </template>
  </SpendingCalendar>
</template>
