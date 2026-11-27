<script setup lang="ts">
import { inject } from 'vue'
import { useMediaQuery } from '@vueuse/core'

import { SpendingCalendar } from '@/widgets/spending-calendar'

import { sharedTxFilter } from './tx-filter.state'
import { OPS_DAY_ASIDE_ID, OPS_TOOLBAR, OPS_TOOLBAR_ID } from './ui/transactions-section'

/**
 * The calendar view (board 375046): its month goes beside the switch, no export here; on a wide window the chosen
 * day and «Впереди» go to the section's column, from the switch's row down.
 */
const inSection = inject(OPS_TOOLBAR, false)
const wide = useMediaQuery('(min-width: 1024px)')
</script>

<template>
  <SpendingCalendar
    :filter="sharedTxFilter"
    :toolbar="inSection ? OPS_TOOLBAR_ID : undefined"
    :aside="inSection && wide ? OPS_DAY_ASIDE_ID : undefined"
  />
</template>
