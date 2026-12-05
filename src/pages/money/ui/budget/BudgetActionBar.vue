<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Gauge, Rows3, Target } from 'lucide-vue-next'

import { Scroller } from '@/shared/ui/scroller'

import type { BudgetPage } from '../../model/use-budget-page'
import BarButton from './BarButton.vue'
import BudgetRegularMenu from './BudgetRegularMenu.vue'
import BudgetReportsMenu from './BudgetReportsMenu.vue'

/**
 * The five buttons under the head, each with its state under the label: three open a sheet, two open a menu. On a
 * phone, and wherever the column is too narrow for five buttons (a detail panel beside it), the bar is one strip that
 * scrolls sideways; the width asked is the column's own (a container query), not the window's.
 */
const props = defineProps<{ page: BudgetPage }>()
const { t } = useI18n()
const goalsState = computed(() => {
  const count = t('budgetPage.bar.goalsState', { count: props.page.progress.data.value?.length ?? 0 })
  const behind = props.page.goalsBehind.value
  return behind ? `${count} · ${t('budgetPage.bar.goalsBehind', { count: behind })}` : count
})
</script>

<template>
  <div class="@container min-w-0">
  <Scroller orientation="horizontal" class="-mx-4 px-4 md:mx-0 md:px-0" data-budget-bar data-tour="budget-bar">
    <div class="grid auto-cols-[minmax(11rem,1fr)] grid-flow-col gap-2 @[60rem]:grid-flow-row @[60rem]:grid-cols-5">
      <BarButton :icon="Gauge" :label="t('budgetPage.bar.limits')" data-bar="limits" @click="props.page.sheets.show('limits')">
        <template #state>{{ t('budgetPage.bar.limitsState', { count: props.page.limited.value, total: props.page.data.value?.categories.length ?? 0 }) }}</template>
      </BarButton>
      <BarButton :icon="Rows3" :label="t('budgetPage.bar.plan')" data-bar="plan" @click="props.page.sheets.show('plan')">
        <template #state>{{ t('budgetPage.bar.planState') }}</template>
      </BarButton>
      <BarButton :icon="Target" :label="t('budgetPage.bar.goals')" data-bar="goals" @click="props.page.sheets.show('goals')">
        <template #state>
          {{ goalsState }}
        </template>
      </BarButton>
      <BudgetRegularMenu :page="props.page" />
      <BudgetReportsMenu :page="props.page" />
    </div>
  </Scroller>
  </div>
</template>
