<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatChartSpan, spanDelta, spanIndexes, spanOperations } from '@/shared/lib/chart-span'
import { useIsPhone } from '@/shared/lib/phone'
import { useChartSpan } from '@/shared/lib/use-chart-span'
import { Card } from '@/shared/ui/card'
import { ChartSpanHead, ChartSpanLink } from '@/shared/ui/chart-span'
import { ProgressBar } from '@/shared/ui/progress-bar'

import { GOAL_CHART } from '@/widgets/budget-sheets'
import { forecastMonth } from '@/widgets/budget-sheets'
import type { GoalView } from '@/widgets/budget-sheets'
import { GoalChart } from '@/widgets/budget-sheets'

/**
 * The goal's card (boards 529264, 995356): its name, what is saved, «из 180 000 ₽ · к июлю 2027», the bar, the
 * projection chart and its legend. Months dragged on the chart turn «из …» into what was saved over them, with a link
 * to the goal wallets' operations of those months.
 */
const props = defineProps<{ view: GoalView }>()
const { t, locale } = useI18n()
const isPhone = useIsPhone()
const { span } = useChartSpan()
const spanned = computed(() => {
  const series = props.view.series.value
  const ends = spanIndexes(
    series.map((point) => point.month),
    span.value,
  )
  if (!span.value || !ends) return null
  const { amount } = spanDelta(
    series.map((point) => point.value),
    ends.first,
    ends.last,
  )
  const scope = props.view.filter.value?.scope
  return { amount, label: formatChartSpan(span.value, locale.value), to: spanOperations(span.value, scope ? { scope } : {}) }
})

const entry = computed(() => props.view.entry.value)
const byWhen = computed(() => {
  const when = forecastMonth(entry.value?.goal.deadline ?? null)
  return when ? t('budgetScreen.by', { month: t(`budgetScreen.toMonth.${when.month}`, { year: when.year }) }) : null
})
const LEGEND = [
  { key: 'saved', mark: 'border-t-2 border-chart-actual' },
  { key: 'needed', mark: 'border-t-[1.5px] border-dashed border-chart-actual' },
  { key: 'current', mark: 'border-t-[1.5px] border-dashed border-strong' },
] as const
</script>

<template>
  <Card class="min-w-0" data-tour="goal-hero" data-goal-hero>
    <div v-if="entry" class="grid min-w-0 gap-4">
      <div class="grid min-w-0 gap-0.5">
        <p class="truncate text-sm text-muted-foreground">{{ entry.goal.name }}</p>
        <p class="figure truncate"><Money :amount="entry.saved" :currency="entry.goal.currency" :decimals="0" /></p>
        <ChartSpanHead v-if="spanned" :label="spanned.label" class="h-5 text-sm text-muted-foreground" @clear="span = null">
          <Money :amount="spanned.amount" :currency="entry.goal.currency" :decimals="0" signed />
        </ChartSpanHead>
        <p v-else class="text-sm text-muted-foreground">
          {{ t('budgetScreen.of') }} <Money :amount="entry.goal.target_amount" :currency="entry.goal.currency" :decimals="0" />
          <template v-if="byWhen"> · {{ byWhen }}</template>
        </p>
      </div>
      <ProgressBar :value="props.view.pct.value" :label="entry.goal.name" />
      <GoalChart v-model:span="span" :view="props.view" :height="isPhone ? GOAL_CHART.phone : GOAL_CHART.desktop" />
      <ChartSpanLink v-if="spanned" :to="spanned.to" class="-my-2" />
      <ul class="flex flex-wrap gap-x-3.5 gap-y-1 text-2xs font-medium text-muted-foreground">
        <li v-for="item in LEGEND" :key="item.key" class="flex h-4 items-center gap-1.5">
          <span class="w-3.5" :class="item.mark" aria-hidden="true" />{{ t(`goalScreen.legend.${item.key}`) }}
        </li>
      </ul>
    </div>
  </Card>
</template>
