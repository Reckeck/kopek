<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { Gauge, Rows3, Target, Zap } from 'lucide-vue-next'

import type { BudgetPage } from '../../model/use-budget-page'
import BarButton from './BarButton.vue'
import BudgetRegularMenu from './BudgetRegularMenu.vue'
import BudgetReportsMenu from './BudgetReportsMenu.vue'

/**
 * The six buttons under the head (five below the advanced level), each with its state under the label: three open a sheet, two open a menu, one opens «Автоматизации». On a
 * phone, and wherever the column is narrow (a detail panel beside it), the bar is two columns; it widens to three and six
 * by the column's own width (a container query), not the window's.
 */
const props = defineProps<{ page: BudgetPage }>()
const { t } = useI18n()
const GRID_SIX = 'grid-cols-2 @[36rem]:grid-cols-3 @[70rem]:grid-cols-6'
const GRID_FIVE = 'grid-cols-2 @[36rem]:grid-cols-3 @[60rem]:grid-cols-5'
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
  <div class="@container min-w-0" data-budget-bar data-tour="budget-bar">
    <div class="grid gap-2" :class="props.page.automationsShown.value ? GRID_SIX : GRID_FIVE">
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
  </div>
</template>
