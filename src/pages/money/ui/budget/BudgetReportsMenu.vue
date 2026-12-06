<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChartColumn } from 'lucide-vue-next'

import { AdaptivePanel } from '@/shared/ui/adaptive-panel'
import { PickerRow } from '@/shared/ui/picker-sheet'

import { REPORT_KINDS } from '../../lib/reports-view'
import type { BudgetPage } from '../../model/use-budget-page'
import BarButton from './BarButton.vue'

/** «Отчёты ▾»: the five reports of the month on the app's picker surface; each opens `money-reports` on the same month. */
const props = defineProps<{ page: BudgetPage }>()
const { t } = useI18n()
const open = ref(false)

function pick(kind: string) {
  open.value = false
  props.page.openReport(kind)
}
</script>

<template>
  <AdaptivePanel
    v-model:open="open"
    surface="picker"
    :title="t('budgetPage.bar.reports')"
    overlay="budget-reports-menu"
    width="w-[min(18rem,calc(100vw-2rem))]"
    align="end"
  >
    <template #trigger>
      <BarButton :icon="ChartColumn" :label="t('budgetPage.bar.reports')" menu data-bar="reports">
        <template #state>{{ t('budgetPage.bar.reportsState') }}</template>
      </BarButton>
    </template>
    <ul class="grid min-w-0" data-reports-menu>
      <li v-for="kind in REPORT_KINDS" :key="kind" class="min-w-0">
        <PickerRow
          :title="t(`budgetPage.reports.${kind}.title`)"
          :subtitle="t(`budgetPage.reports.${kind}.hint`)"
          :data-report-item="kind"
          @click="pick(kind)"
        />
      </li>
    </ul>
  </AdaptivePanel>
</template>
