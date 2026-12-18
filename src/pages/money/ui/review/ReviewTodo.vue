<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { LimitsSheet, SavingsSheet } from '@/widgets/budget-sheets'
import { Badge } from '@/shared/ui/badge'

import type { ReviewScreen } from '../../model/use-review'
import { useReviewTodo } from '../../model/use-review-todo'
import BudgetBlock from '../budget/BudgetBlock.vue'
import BudgetTodo from '../budget/BudgetTodo.vue'

/**
 * R1 «Сделать»: the budget to-do of the anchor month (`screen.queries.actions`) with its count; hidden while there is
 * nothing to do. The block stays mounted when it hides, so a sheet an item opened outlives the item it fixed.
 */
const props = defineProps<{ screen: ReviewScreen }>()
const { t } = useI18n()
const todo = useReviewTodo(props.screen)
const sheets = todo.sheets
const actions = props.screen.queries.actions
const count = computed(() => actions.data.value?.length ?? 0)
const shown = computed(() => count.value > 0 || Boolean(actions.error.value))
</script>

<template>
  <BudgetBlock v-show="shown" :title="t('budgetReview.todo.title')" data-review-todo data-tour="review-todo">
    <template #action>
      <Badge v-if="count" variant="neutral" class="tabular-nums" data-review-todo-count>{{ count }}</Badge>
    </template>
    <BudgetTodo :host="todo.host" />
    <LimitsSheet
      :open="sheets.isOpen('limits')"
      :month="todo.month.value"
      :focus-category-id="sheets.focus.value"
      @update:open="sheets.setOpen('limits', $event)"
    />
    <SavingsSheet :open="sheets.isOpen('goals')" @update:open="sheets.setOpen('goals', $event)" />
  </BudgetBlock>
</template>
