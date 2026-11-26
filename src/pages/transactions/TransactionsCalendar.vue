<script setup lang="ts">
import { inject } from 'vue'

import { SpendingCalendar } from '@/widgets/spending-calendar'

import { sharedTxFilter } from './tx-filter.state'
import { OPS_TOOLBAR, OPS_TOOLBAR_ID } from './ui/transactions-section'

/** The calendar view: its month goes beside the switch; no export here (board 375046). */
const inSection = inject(OPS_TOOLBAR, false)
</script>

<template>
  <SpendingCalendar :filter="sharedTxFilter" :toolbar="inSection ? OPS_TOOLBAR_ID : undefined" />
</template>
