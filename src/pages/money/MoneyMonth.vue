<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChartPie } from 'lucide-vue-next'

import { GoalsSheet, LimitsSheet, PlanSheet } from '@/widgets/budget-sheets'
import { useIsPhone } from '@/shared/lib/phone'
import { Button } from '@/shared/ui/button'
import { EmptyState } from '@/shared/ui/empty-state'
import { PageColumn } from '@/shared/ui/page-container'
import { Skeleton } from '@/shared/ui/skeleton'

import { useBudgetPage } from './model/use-budget-page'
import BudgetHeader from './ui/BudgetHeader.vue'
import TaxesEntry from './ui/TaxesEntry.vue'
import BudgetHeadActions from './ui/budget/BudgetHeadActions.vue'
import BudgetCategories from './ui/budget/BudgetCategories.vue'
import BudgetCategoryPanel from './ui/budget/BudgetCategoryPanel.vue'
import BudgetDays from './ui/budget/BudgetDays.vue'
import BudgetHero from './ui/budget/BudgetHero.vue'
import BudgetStructure from './ui/budget/BudgetStructure.vue'
import BudgetTodo from './ui/budget/BudgetTodo.vue'
import BudgetWhere from './ui/budget/BudgetWhere.vue'

/**
 * Budget (`/money`): the chosen month as a story — the figures and the pace, what to do, the categories that drive it,
 * what the spending is made of and where the income went (`get_budget_overview`, `get_budget_actions`, all in the base
 * currency). The three buttons under the head open the plan, the limits and the goals as sheets (budget rework W2: an
 * interim place until W3 / W5; the payments and the reports are tabs of the section now); a category row opens its
 * panel (a sheet on a phone). A closed month reads the same,
 * without the day-to-day pace.
 */
const { t } = useI18n()
const page = useBudgetPage()
const phone = useIsPhone()
const data = page.data
const empty = computed(
  () => data.value !== null && !data.value.categories.length && Number(data.value.hero.income) === 0 && Number(data.value.hero.spent) === 0,
)
const sheets = page.sheets
</script>

<template>
  <PageColumn>
    <BudgetHeader :shown="page.shown" />
    <BudgetHeadActions :page="page" />
    <Skeleton v-if="!data" class="h-72 w-full rounded-lg" />
    <EmptyState v-else-if="empty" class="mt-8 border-transparent bg-transparent" :icon="ChartPie" :title="t('budgetScreen.noLimits')" data-month-empty>
      <Button variant="outline" data-month-set-limits @click="sheets.show('limits')">{{ t('budgetScreen.setLimits') }}</Button>
    </EmptyState>
    <template v-else>
      <BudgetHero :overview="data" :planned-income="page.plannedIncome.value" />
      <BudgetTodo :page="page" />
      <BudgetCategories :page="page" :overview="data" />
      <div class="grid min-w-0 gap-4 lg:grid-cols-2 lg:gap-6">
        <BudgetStructure :overview="data" />
        <BudgetDays :overview="data" />
      </div>
      <BudgetWhere :page="page" :overview="data" />
      <TaxesEntry />
    </template>
    <BudgetCategoryPanel v-if="phone && data" phone :page="page" :overview="data" />
    <template v-if="!phone" #panel>
      <BudgetCategoryPanel v-if="data && page.picked.value" :phone="false" :page="page" :overview="data" />
    </template>
  </PageColumn>
  <LimitsSheet :open="sheets.isOpen('limits')" :month="page.shown.month.value" :focus-category-id="sheets.focus.value" @update:open="sheets.setOpen('limits', $event)" />
  <PlanSheet :open="sheets.isOpen('plan')" :month="page.shown.month.value" @update:open="sheets.setOpen('plan', $event)" />
  <GoalsSheet :open="sheets.isOpen('goals')" :month="page.shown.month.value" @update:open="sheets.setOpen('goals', $event)" />
</template>
