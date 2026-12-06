<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { formatMonthKey } from '@/shared/lib/format'
import { OptionPicker } from '@/shared/ui/option-picker'

import { REPORT_KINDS, type ReportTab } from '../../lib/reports-view'
import type { ReportsScreen } from '../../model/use-reports'

/**
 * The head of «Отчёты»: the report's title for the month and the picker «Отчёт» with the five kinds — a field, not a
 * second row of tabs under the section's pages (budget rework W2, revised). A kind is an address of its own
 * (`/money/reports/<kind>`) that keeps the month and replaces the previous one.
 */
const props = defineProps<{ screen: ReportsScreen }>()
const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const monthName = (key: string) => {
  const name = formatMonthKey(key, { month: 'long' })
  return name.charAt(0).toUpperCase() + name.slice(1)
}
const heading = computed(() =>
  t(`budgetReports.heading.${props.screen.tab.value}`, {
    year: props.screen.month.value.slice(0, 4),
    month: monthName(props.screen.month.value),
    previous: monthName(props.screen.previous.value),
  }),
)
const kinds = computed(() => REPORT_KINDS.map((kind) => ({ value: kind, label: t(`budgetReports.tab.${kind}`) })))

function open(kind: string) {
  if (kind === props.screen.tab.value) return
  void router.replace({ name: 'money-reports', params: { kind: kind as ReportTab }, query: route.query })
}
</script>

<template>
  <header class="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-3" data-reports-head>
    <h2 class="min-w-0 truncate text-lg font-semibold" data-reports-heading>{{ heading }}</h2>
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
