<script setup lang="ts">
import { PageColumn } from '@/shared/ui/page-container'

import { useReports } from './model/use-reports'
import ReportCategories from './ui/reports/ReportCategories.vue'
import ReportCompare from './ui/reports/ReportCompare.vue'
import ReportFlow from './ui/reports/ReportFlow.vue'
import ReportInflation from './ui/reports/ReportInflation.vue'
import ReportsHead from './ui/reports/ReportsHead.vue'
import ReportYear from './ui/reports/ReportYear.vue'

/**
 * «Отчёты» (`/money/reports/:kind?`, the month in `?month=`): the Budget's five reports — flow, year, categories,
 * compare and inflation — over the reports the core already counts. One reading column; the tab is the address.
 */
const screen = useReports()
</script>

<template>
  <PageColumn data-money-reports>
    <ReportsHead :screen="screen" />
    <div class="min-w-0" data-tour="reports-body">
      <ReportFlow v-if="screen.tab.value === 'flow'" :screen="screen" />
      <ReportYear v-else-if="screen.tab.value === 'year'" :screen="screen" />
      <ReportCategories v-else-if="screen.tab.value === 'categories'" :screen="screen" />
      <ReportCompare v-else-if="screen.tab.value === 'compare'" :screen="screen" />
      <ReportInflation v-else :screen="screen" />
    </div>
  </PageColumn>
</template>
