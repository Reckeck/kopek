<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { useIsPhone } from '@/shared/lib/phone'
import { Card } from '@/shared/ui/card'
import { ProgressBar } from '@/shared/ui/progress-bar'

import { GOAL_CHART } from '../../lib/goal-chart'
import { forecastMonth } from '../../lib/plan-view'
import type { GoalView } from '../../model/use-goal-view'
import GoalChart from './GoalChart.vue'

/**
 * The goal's card (boards 529264, 995356): its name, what is saved, «из 180 000 ₽ · к июлю 2027», the bar, the
 * projection chart and its legend.
 */
const props = defineProps<{ view: GoalView }>()
const { t } = useI18n()
const isPhone = useIsPhone()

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
        <p class="text-sm text-muted-foreground">
          {{ t('budgetScreen.of') }} <Money :amount="entry.goal.target_amount" :currency="entry.goal.currency" :decimals="0" />
          <template v-if="byWhen"> · {{ byWhen }}</template>
        </p>
      </div>
      <ProgressBar :value="props.view.pct.value" :label="entry.goal.name" />
      <GoalChart :view="props.view" :height="isPhone ? GOAL_CHART.phone : GOAL_CHART.desktop" />
      <ul class="flex flex-wrap gap-x-3.5 gap-y-1 text-2xs font-medium text-muted-foreground">
        <li v-for="item in LEGEND" :key="item.key" class="flex h-4 items-center gap-1.5">
          <span class="w-3.5" :class="item.mark" aria-hidden="true" />{{ t(`goalScreen.legend.${item.key}`) }}
        </li>
      </ul>
    </div>
  </Card>
</template>
