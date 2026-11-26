<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { useIsPhone } from '@/shared/lib/phone'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'

import type { MonthView } from '../../model/use-month-view'
import BudgetCardHeader from '../BudgetCardHeader.vue'
import BudgetPaceRow from './BudgetPaceRow.vue'

/**
 * «Категории» (boards 439638, 439319): each limit with what is spent, the pace bar and what is left. «Лимиты ›» goes
 * to the plan on a desktop; on a phone, whose plan draws no limits, it asks for them here (`limits`).
 */
const props = defineProps<{ view: MonthView }>()
const emit = defineEmits<{ limits: [] }>()
const { t } = useI18n()
const isPhone = useIsPhone()
</script>

<template>
  <Card flush class="overflow-hidden" data-tour="budget-categories">
    <BudgetCardHeader
      :title="t('budgetScreen.categories')"
      :link="t('budgetScreen.limits')"
      :to="isPhone ? undefined : { name: 'money-plan' }"
      @action="emit('limits')"
    />
    <SectionState
      :loading="props.view.budgets.loading.value"
      :error="props.view.budgets.error.value"
      :empty="props.view.budgets.ready.value && !props.view.rows.value.length"
      :empty-title="t('budgetScreen.noLimits')"
      :rows="4"
      @retry="props.view.budgets.refetch()"
    >
      <div class="divide-y divide-border">
        <BudgetPaceRow
          v-for="row in props.view.rows.value"
          :key="row.budget.id"
          :budget="row.budget"
          :status="row.status"
          :name="row.name"
          :pace="props.view.monthGone.value"
        />
      </div>
    </SectionState>
  </Card>
</template>
