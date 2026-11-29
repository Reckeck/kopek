<script setup lang="ts">
import { inject } from 'vue'
import { useMediaQuery } from '@vueuse/core'

import { SpendingCalendar } from '@/widgets/spending-calendar'

import { sharedTxFilter } from './tx-filter.state'
import { OPS_DAY_ASIDE_ID, OPS_TOOLBAR } from './ui/transactions-section'

/**
 * The calendar view (board 375046, one reading column, owner 27.11): the calendar and «Впереди» in the column; on a
 * wide window the chosen day opens in the section's panel on the right, from the switch's row down.
 */
const inSection = inject(OPS_TOOLBAR, false)
const wide = useMediaQuery('(min-width: 1024px)')
</script>

<template>
  <SpendingCalendar :filter="sharedTxFilter" :aside="inSection && wide ? OPS_DAY_ASIDE_ID : undefined" />
</template>
