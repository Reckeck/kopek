<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { LimitsSheet, SavingsSheet } from '@/widgets/budget-sheets'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'

import type { ReviewScreen } from '../../model/use-review'
import { useReviewTodo } from '../../model/use-review-todo'
import { TODO_SHOWN } from '../../model/use-budget-page'
import BudgetBlock from '../budget/BudgetBlock.vue'
import BudgetTodo from '../budget/BudgetTodo.vue'

/**
 * R1 «Сделать»: the budget to-do of the anchor month (`screen.queries.actions`) with its count; hidden while there is
 * nothing to do. «Ещё N» sits beside the count and opens the rest in place. The block stays mounted when it hides, so a
 * sheet an item opened outlives the item it fixed.
 */
const props = defineProps<{ screen: ReviewScreen }>()
const { t } = useI18n()
const todo = useReviewTodo(props.screen)
const sheets = todo.sheets
const actions = props.screen.queries.actions
const count = computed(() => actions.data.value?.length ?? 0)
const shown = computed(() => count.value > 0 || Boolean(actions.error.value))
const all = ref(false)
const hidden = computed(() => Math.max(0, count.value - TODO_SHOWN))
</script>

<template>
  <BudgetBlock v-show="shown" :title="t('budgetReview.todo.title')" data-review-todo data-tour="review-todo">
    <template #action>
      <div class="flex items-center gap-2">
        <Badge v-if="count" variant="neutral" class="tabular-nums" data-review-todo-count>{{ count }}</Badge>
        <Button v-if="hidden && !all" variant="ghost" size="sm" class="-my-1" data-todo-more @click="all = true">
          {{ t('budgetPage.todo.more', { count: hidden }) }}
        </Button>
      </div>
    </template>
    <BudgetTodo v-model:all="all" :host="todo.host" />
    <LimitsSheet
      :open="sheets.isOpen('limits')"
      :month="todo.month.value"
      :focus-category-id="sheets.focus.value"
      @update:open="sheets.setOpen('limits', $event)"
    />
    <SavingsSheet :open="sheets.isOpen('goals')" @update:open="sheets.setOpen('goals', $event)" />
  </BudgetBlock>
</template>
