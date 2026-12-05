<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { Card } from '@/shared/ui/card'

import { forecastMonth } from '@/widgets/budget-sheets'
import type { GoalView } from '@/widgets/budget-sheets'
import BudgetCardHeader from '../BudgetCardHeader.vue'

/**
 * «Прогноз» (boards 529264, 995356): what a month brings the goal now, what it needs a month to make the deadline (red
 * when the pace falls short), and when the target is reached at the current pace.
 */
const props = defineProps<{ view: GoalView }>()
const { t } = useI18n()

const currency = computed(() => props.view.goal.value?.currency ?? '')
const forecast = computed(() => props.view.forecast.value)
const reachBy = computed(() => {
  const value = forecast.value
  if (!value) return ''
  if (value.done) return t('goalScreen.reached')
  const when = forecastMonth(value.reachBy)
  return when ? t('budgetScreen.by', { month: t(`budgetScreen.toMonth.${when.month}`, { year: when.year }) }) : t('goal.notAccumulating')
})
const ROW = 'flex items-center justify-between gap-3 border-b border-border py-3 text-sm last:border-b-0'
</script>

<template>
  <Card flush class="overflow-hidden" data-tour="goal-forecast" data-goal-forecast>
    <BudgetCardHeader :title="t('goalCard.forecast')" />
    <div v-if="forecast" class="grid px-4 pb-3">
      <div :class="ROW">
        <span class="text-muted-foreground">{{ t('goalScreen.paceNow') }}</span>
        <i18n-t keypath="goalScreen.perMonth" tag="span" class="font-medium">
          <template #amount><Money :amount="forecast.pace" :currency="currency" :decimals="0" /></template>
        </i18n-t>
      </div>
      <div v-if="forecast.need !== null" :class="ROW" data-goal-need-row>
        <span :class="forecast.behind ? 'text-destructive' : 'text-muted-foreground'">{{ t('goalScreen.need') }}</span>
        <i18n-t keypath="goalScreen.perMonth" tag="span" class="font-medium" :class="forecast.behind && 'text-destructive'">
          <template #amount><Money :amount="forecast.need" :currency="currency" :decimals="0" /></template>
        </i18n-t>
      </div>
      <div :class="ROW">
        <span class="text-muted-foreground">{{ t('goalScreen.atPace') }}</span>
        <span class="font-medium">{{ reachBy }}</span>
      </div>
    </div>
  </Card>
</template>
