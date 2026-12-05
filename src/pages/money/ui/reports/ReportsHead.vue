<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { formatMonthKey } from '@/shared/lib/format'
import { Scroller } from '@/shared/ui/scroller'
import { Tabs } from '@/shared/ui/tabs'

import { REPORT_KINDS, type ReportTab } from '../../lib/reports-view'
import type { ReportsScreen } from '../../model/use-reports'

/**
 * The head of «Отчёты»: the report's title for the month and the five tabs in a fading, sideways-scrolling strip. A tab is
 * an address of its own (`/money/reports/<kind>`) that keeps the month and replaces the previous one, so the top bar's
 * Back and trail («Бюджет › Отчёты») lead to the Budget of the same month, not to the tab before.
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
const tabs = computed(() => REPORT_KINDS.map((kind) => ({ value: kind, label: t(`budgetReports.tab.${kind}`) })))

function open(kind: string) {
  if (kind === props.screen.tab.value) return
  void router.replace({ name: 'money-reports', params: { kind: kind as ReportTab }, query: route.query })
}
</script>

<template>
  <header class="grid min-w-0 gap-3" data-reports-head>
    <h2 class="truncate text-lg font-semibold" data-reports-heading>{{ heading }}</h2>
    <Scroller
      orientation="horizontal"
      class="scrollbar-none min-w-0 [&_[role=tablist]]:max-w-none [&_[role=tablist]]:overflow-visible"
      data-tour="reports-tabs"
      data-reports-tabs
    >
      <Tabs :model-value="props.screen.tab.value" :tabs="tabs" @update:model-value="open" />
    </Scroller>
  </header>
</template>
