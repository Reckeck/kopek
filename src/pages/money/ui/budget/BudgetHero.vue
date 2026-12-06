<script setup lang="ts">
import { computed } from 'vue'
import { ChevronRight } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'

import { Money } from '@/entities/currency'
import { lastDay } from '@/shared/lib/drill'
import { formatDayMonth } from '@/shared/lib/format'
import { Badge } from '@/shared/ui/badge'
import { Card, CARD_HEAD_LINK } from '@/shared/ui/card'

import { showsSavingsRate } from '../../lib/budget-hero'
import { burnChart } from '../../lib/burn-chart'
import BudgetBurnChart from './BudgetBurnChart.vue'
import BudgetFigure from './BudgetFigure.vue'

/**
 * «Итог»: what is left for everyday spending until the month's end and at which pace, the burn-down of it, and the
 * month's figures (income, spent, put aside, savings rate, payday, what is ahead). Everything is in the overview's
 * currency and comes from the one query, so the day's allowance is the same number the chart ends on. `plannedIncome`
 * is the income the month's pool counts on: with it «Пришло» reads "actual of planned", so the figure does not look
 * like the whole income of a month whose paydays are still ahead.
 */
const props = defineProps<{ overview: BudgetOverview; plannedIncome?: string | null }>()
const { t } = useI18n()

const hero = computed(() => props.overview.hero)
const chart = computed(() => burnChart(props.overview))
const money = computed(() => props.overview.currency)
const savingsRateShown = computed(() => showsSavingsRate(props.overview.month, hero.value.put_aside))
const end = computed(() => formatDayMonth(`${lastDay(props.overview.month)}T12:00:00`))
const ahead = computed(() => {
  const plan = hero.value.plan_left_today
  const left = hero.value.left
  return plan === null || left === null ? 0 : Number(plan) - Number(left)
})
const shortfall = computed(() => (hero.value.forecast_end === null ? null : Number(hero.value.forecast_end)))
const LEGEND = [
  { key: 'left', mark: 'border-t-2 border-chart-actual' },
  { key: 'plan', mark: 'border-t-[1.5px] border-dashed border-strong' },
  { key: 'forecast', mark: 'border-t-2 border-dashed border-chart-over' },
] as const
</script>

<template>
  <Card class="min-w-0" data-budget-hero data-tour="budget-figures">
    <div class="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_16rem]">
    <div class="grid min-w-0 content-start gap-1.5">
      <div class="flex items-start justify-between gap-2">
        <p class="text-sm text-muted-foreground">
          {{ t(hero.left === null ? 'budgetPage.hero.spentTitle' : 'budgetPage.hero.leftUntil', { date: end }) }}
        </p>
        <RouterLink :to="{ name: 'money-pace' }" :class="[CARD_HEAD_LINK, 'whitespace-nowrap']" data-hero-pace>
          {{ t('budgetPage.hero.pace') }}<ChevronRight class="size-4" />
        </RouterLink>
      </div>
      <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <p class="figure" data-hero-left>
          <Money :amount="hero.left ?? hero.spent_flexible" :currency="money" :decimals="0" />
        </p>
        <Badge v-if="hero.left !== null && Math.abs(ahead) >= 1" :variant="ahead > 0 ? 'destructive' : 'success'" data-hero-status>
          {{ t(ahead > 0 ? 'budgetPage.hero.fasterThanPlan' : 'budgetPage.hero.slowerThanPlan') }}
          <Money class="ml-1" :amount="Math.abs(ahead)" :currency="money" :decimals="0" />
        </Badge>
      </div>
      <div v-if="hero.per_day !== null && Number(hero.left) > 0" class="grid gap-0.5 text-sm" data-hero-per-day>
        <p class="text-muted-foreground"><Money :amount="hero.per_day" :currency="money" :decimals="0" /> {{ t('budgetPage.hero.perDay') }}</p>
        <i18n-t v-if="shortfall !== null && shortfall < 0" keypath="budgetPage.hero.shortfall" tag="p" class="text-destructive">
          <template #amount><Money :amount="Math.abs(shortfall)" :currency="money" :decimals="0" /></template>
        </i18n-t>
      </div>
      <p v-else-if="hero.left !== null" class="text-sm text-destructive" data-hero-over>{{ t('budgetPage.hero.noneLeft') }}</p>
      <BudgetBurnChart v-if="chart" :chart="chart" class="mt-2" />
      <ul v-if="chart" class="flex flex-wrap gap-x-3.5 gap-y-1 text-2xs font-medium text-muted-foreground">
        <li v-for="item in LEGEND" :key="item.key" class="flex h-4 items-center gap-1.5">
          <span class="w-3.5" :class="item.mark" aria-hidden="true" />{{ t(`budgetPage.hero.legend.${item.key}`) }}
        </li>
      </ul>
    </div>
    <dl class="grid min-w-0 content-start gap-2 text-sm" data-hero-figures>
      <BudgetFigure :label="t('budgetPage.hero.income')">
        <i18n-t v-if="props.plannedIncome" keypath="budgetPage.hero.incomeOf" tag="span" data-hero-income-of>
          <template #actual><Money :amount="hero.income" :currency="money" :decimals="0" /></template>
          <template #planned>
            <Money class="font-normal text-muted-foreground" :amount="props.plannedIncome" :currency="money" :decimals="0" />
          </template>
        </i18n-t>
        <Money v-else :amount="hero.income" :currency="money" :decimals="0" />
      </BudgetFigure>
      <BudgetFigure :label="t('budgetPage.hero.spent')"><Money :amount="hero.spent" :currency="money" :decimals="0" /></BudgetFigure>
      <BudgetFigure sub :label="t('budgetPage.hero.fixed')"><Money :amount="hero.spent_fixed" :currency="money" :decimals="0" /></BudgetFigure>
      <BudgetFigure sub :label="t('budgetPage.hero.flexible')"><Money :amount="hero.spent_flexible" :currency="money" :decimals="0" /></BudgetFigure>
      <BudgetFigure rule tone="text-success" :label="t('budgetPage.hero.putAside')">
        <Money :amount="hero.put_aside" :currency="money" :decimals="0" />
      </BudgetFigure>
      <BudgetFigure v-if="savingsRateShown" :label="t('budgetPage.hero.savingsRate')" data-hero-savings-rate>
        {{ Math.round(Number(hero.savings_rate_pct)) }} %
        <span v-if="hero.savings_target_pct !== null" class="font-normal text-muted-foreground">
          {{ t('budgetPage.hero.target', { pct: Math.round(Number(hero.savings_target_pct)) }) }}
        </span>
      </BudgetFigure>
      <BudgetFigure v-if="hero.days_to_payday !== null" rule :label="t('budgetPage.hero.payday')">
        {{ t('budgetPage.hero.days', { count: hero.days_to_payday }) }}
      </BudgetFigure>
      <BudgetFigure v-if="hero.upcoming.count" :label="t('budgetPage.hero.upcoming')">
        {{ hero.upcoming.count }} · <Money :amount="hero.upcoming.amount" :currency="money" :decimals="0" />
      </BudgetFigure>
    </dl>
    </div>
  </Card>
</template>
