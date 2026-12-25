<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'

import { OperationsFeed } from '@/widgets/operations-feed'
import { useCategories } from '@/shared/api/queries'
import { categoryKeyLabel } from '@/shared/lib/categories'
import { useReportBasisStore } from '@/shared/store/report-basis'
import { Button } from '@/shared/ui/button'

import { monthTitle } from '../../lib/month-title'
import { type ReportPick, type ReportPickHost, pickScope } from '../../lib/report-panel'

/**
 * What a report's selection is made of (budget rework W7): the month of «Поток» or the category of «Категории» by
 * name, the way to its own page, and the operations feed locked to exactly it — the month's days, or the category
 * over the months the report reads. A row opens the operation card in the page's panel (a sheet on a phone).
 */
const props = defineProps<{ screen: ReportPickHost; pick: ReportPick }>()
const { t } = useI18n()
const categories = useCategories()
const reportBasis = useReportBasisStore()
const scope = computed(() =>
  pickScope(props.pick, props.screen.first.value, props.screen.month.value, reportBasis.basis),
)
const title = computed(() =>
  props.pick.kind === 'month' ? monthTitle(props.pick.month) : categoryKeyLabel(props.pick.key, categories.data.value, t),
)
const range = computed(() => {
  const from = monthTitle(props.screen.first.value)
  const to = monthTitle(props.screen.month.value)
  return from === to ? from : t('budgetReports.period', { from, to })
})
const own = computed(() =>
  props.pick.kind === 'month'
    ? { name: 'money', query: { month: props.pick.month } }
    : { name: 'money-category', params: { key: props.pick.key }, query: { month: props.screen.month.value } },
)
</script>

<template>
  <div class="grid grid-cols-[minmax(0,1fr)] gap-4 py-4" data-report-detail :data-report-pick="props.pick.kind">
    <header class="flex items-start gap-3 px-6 pe-14">
      <div class="grid min-w-0 flex-1 gap-1">
        <h2 class="heading-section min-w-0 truncate" data-report-detail-title>{{ title }}</h2>
        <p class="text-sm text-muted-foreground">
          {{ props.pick.kind === 'month' ? t('budgetReports.panel.month') : t('budgetReports.panel.category', { range }) }}
        </p>
      </div>
      <Button as-child variant="outline" size="sm" class="shrink-0">
        <RouterLink :to="own" data-report-detail-open>
          {{ t(props.pick.kind === 'month' ? 'budgetReports.flow.open' : 'budgetReports.panel.openCategory') }}
        </RouterLink>
      </Button>
    </header>
    <OperationsFeed
      :title="t('budgetReports.panel.operations')"
      :locked="scope"
      :filters="props.pick.kind === 'month' ? ['category', 'account', 'search'] : ['account', 'search']"
      :rows="10"
      purchases
      bare
      pad="panel"
      counted
      :empty-title="t('budgetReports.panel.empty')"
      data-report-feed
    />
  </div>
</template>
