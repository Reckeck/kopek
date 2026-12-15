<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { OptionPicker } from '@/shared/ui/option-picker'

import { monthShort, type ReportTab } from '../../lib/reports-view'
import type { ReportsScreen } from '../../model/use-reports'

/**
 * The head of «Отчёты» (budget rework W6): the question the open report answers, the months it reads, and the picker
 * «Отчёт» — a field, not a second row of tabs under the section's pages. A report is an address of its own
 * (`/money/reports/<kind>`) that keeps the month and replaces the previous one.
 */
const props = defineProps<{ screen: ReportsScreen }>()
const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const short = (key: string) => `${monthShort(key)} ${key.slice(0, 4)}`
const period = computed(() => t('budgetReports.period', { from: short(props.screen.shownFrom.value), to: short(props.screen.month.value) }))
const kinds = computed(() => props.screen.kinds.value.map((kind) => ({ value: kind, label: t(`budgetReports.tab.${kind}`) })))

function open(kind: string) {
  if (kind === props.screen.tab.value) return
  void router.replace({ name: 'money-reports', params: { kind: kind as ReportTab }, query: route.query })
}
</script>

<template>
  <header class="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-3" data-reports-head>
    <div class="grid min-w-0 gap-0.5">
      <h2 class="min-w-0 text-lg font-semibold" data-reports-heading>{{ t(`budgetReports.heading.${props.screen.tab.value}`) }}</h2>
      <p class="text-sm text-muted-foreground" data-reports-period>{{ period }}</p>
    </div>
    <div class="w-full sm:w-52" data-tour="reports-tabs" data-reports-tabs>
      <OptionPicker
        :model-value="props.screen.tab.value"
        :options="kinds"
        :title="t('budgetReports.kind.label')"
        :aria-label="t('budgetReports.kind.label')"
        data-reports-kind
        @update:model-value="open"
      />
    </div>
  </header>
</template>
