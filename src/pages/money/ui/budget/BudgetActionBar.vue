<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { Gauge, Rows3, Target, Zap } from 'lucide-vue-next'

import { Scroller } from '@/shared/ui/scroller'

import type { BudgetPage } from '../../model/use-budget-page'
import BarButton from './BarButton.vue'
import BudgetRegularMenu from './BudgetRegularMenu.vue'
import BudgetReportsMenu from './BudgetReportsMenu.vue'

/**
 * The six buttons under the head (five below the advanced level), each with its state under the label: three open a sheet, two open a menu, one opens «Автоматизации». On a
 * phone, and wherever the column is too narrow for two rows of three (a detail panel beside it), the bar is one strip that
 * scrolls sideways; the width asked is the column's own (a container query), not the window's.
 */
const props = defineProps<{ page: BudgetPage }>()
const { t } = useI18n()
const GRID_SIX = '@[36rem]:grid-flow-row @[36rem]:grid-cols-3 @[70rem]:grid-cols-6'
const GRID_FIVE = '@[60rem]:grid-flow-row @[60rem]:grid-cols-5'
const router = useRouter()
const goalsState = computed(() => {
  const count = t('budgetPage.bar.goalsState', { count: props.page.progress.data.value?.length ?? 0 })
  const behind = props.page.goalsBehind.value
  return behind ? `${count} · ${t('budgetPage.bar.goalsBehind', { count: behind })}` : count
})
const automationsState = computed(() => {
  const { active, failed } = props.page.automations.value
  const count = t('budgetPage.bar.automationsState', { count: active })
  return failed ? `${count} · ${t('budgetPage.bar.automationsFailed', { count: failed })}` : count
})
</script>

<template>
  <div class="@container min-w-0">
  <Scroller orientation="horizontal" class="-mx-4 px-4 md:mx-0 md:px-0" data-budget-bar data-tour="budget-bar">
    <div class="grid auto-cols-[minmax(11rem,1fr)] grid-flow-col gap-2" :class="props.page.automationsShown.value ? GRID_SIX : GRID_FIVE">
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
      <BarButton
        v-if="props.page.automationsShown.value"
        :icon="Zap"
        :label="t('budgetPage.bar.automations')"
        data-bar="automations"
        @click="router.push({ name: 'automations' })"
      >
        <template #state>{{ automationsState }}</template>
      </BarButton>
    </div>
  </Scroller>
  </div>
</template>
