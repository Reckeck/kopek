<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChartColumn } from 'lucide-vue-next'

import { AdaptivePanel } from '@/shared/ui/adaptive-panel'
import { Button } from '@/shared/ui/button'

import { REPORT_KINDS } from '../../lib/reports-view'
import type { BudgetPage } from '../../model/use-budget-page'
import BarButton from './BarButton.vue'

/** «Отчёты ▾»: the five reports of the month; each opens `money-reports` on the same month. */
const props = defineProps<{ page: BudgetPage }>()
const { t } = useI18n()
const open = ref(false)

function pick(kind: string) {
  open.value = false
  props.page.openReport(kind)
}
</script>

<template>
  <AdaptivePanel v-model:open="open" :title="t('budgetPage.bar.reports')" overlay="budget-reports-menu" width="w-[min(18rem,calc(100vw-2rem))]" align="end">
    <template #trigger>
      <BarButton :icon="ChartColumn" :label="t('budgetPage.bar.reports')" menu data-bar="reports">
        <template #state>{{ t('budgetPage.bar.reportsState') }}</template>
      </BarButton>
    </template>
    <ul class="grid" data-reports-menu>
      <li v-for="kind in REPORT_KINDS" :key="kind">
        <Button variant="row" class="h-auto min-h-10 w-full justify-between gap-3 px-2 py-1.5 font-normal" :data-report-item="kind" @click="pick(kind)">
          <span class="text-sm font-medium">{{ t(`budgetPage.reports.${kind}.title`) }}</span>
          <span class="truncate text-xs text-muted-foreground">{{ t(`budgetPage.reports.${kind}.hint`) }}</span>
        </Button>
      </li>
    </ul>
  </AdaptivePanel>
</template>
