<script setup lang="ts">
import { PageColumn } from '@/shared/ui/page-container'

import { useReports } from './model/use-reports'
import BudgetHeader from './ui/BudgetHeader.vue'
import ReportCategories from './ui/reports/ReportCategories.vue'
import ReportFlow from './ui/reports/ReportFlow.vue'
import ReportInflation from './ui/reports/ReportInflation.vue'
import ReportsHead from './ui/reports/ReportsHead.vue'

/**
 * «Отчёты» (`/money/reports/:kind?`, the month in `?month=`; budget rework W6, decision D7): three reports, each
 * answering one question over the 12 months ending in the shown one — «Поток» (does a month make ends meet),
 * «Категории» (what grows), «Инфляция» (advanced level: the capital in today's money). One reading column; the report
 * is the address. The month and the reading («По периоду ▾») are chosen in the same quiet bar as on «Месяц».
 */
const screen = useReports()
</script>

<template>
  <PageColumn data-money-reports>
    <BudgetHeader :shown="screen.budget" plain />
    <ReportsHead :screen="screen" />
    <div class="min-w-0" data-tour="reports-body">
      <ReportFlow v-if="screen.tab.value === 'flow'" :screen="screen" />
      <ReportCategories v-else-if="screen.tab.value === 'categories'" :screen="screen" />
      <ReportInflation v-else :screen="screen" />
    </div>
  </PageColumn>
</template>
