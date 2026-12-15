<script setup lang="ts">
import type { ReportsScreen } from '../../model/use-reports'
import PersonalInflation from './PersonalInflation.vue'
import ReportInflationCapital from './ReportInflationCapital.vue'

/**
 * «Инфляция»: «Моя инфляция» — how the prices of what the user buys moved (purchase-items W3.8) — and, at the advanced
 * level, the capital in today's money.
 */
const props = defineProps<{ screen: ReportsScreen }>()
</script>

<template>
  <div class="grid gap-4" data-report-inflation>
    <PersonalInflation :screen="props.screen" />
    <ReportInflationCapital v-if="props.screen.advanced.value" :screen="props.screen" />
  </div>
</template>
