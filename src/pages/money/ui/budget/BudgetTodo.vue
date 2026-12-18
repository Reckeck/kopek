<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { SaveShareDialog } from '@/features/automation-edit'
import type { RegularPreset } from '@/shared/lib/regular-preset'
import { Button } from '@/shared/ui/button'
import { SectionState } from '@/shared/ui/section-state'

import type { BudgetTodoHost } from '../../model/budget-todo'
import { TODO_SHOWN } from '../../model/use-budget-page'
import BudgetTodoRow from './BudgetTodoRow.vue'

/**
 * «Что сделать»: the month's items, five at a time, each with the one button that does it. Every button lands where
 * the host says: the limits sheet on the category, its operations or detail, an auto-transfer to the goal, the regular
 * payment's editor. «×» hides an item for this month. The block around it is the screen's.
 */
const props = defineProps<{ host: BudgetTodoHost }>()
const { t } = useI18n()
const all = ref(false)
const transferGoal = ref('')
const transferOpen = ref(false)

const actions = props.host.actions
const list = computed(() => actions.data.value ?? [])
const visible = computed(() => (all.value ? list.value : list.value.slice(0, TODO_SHOWN)))
const hidden = computed(() => Math.max(0, list.value.length - TODO_SHOWN))

type Pressed = 'primary' | 'secondary'
const LABELS: Record<BudgetActionCode, { primary: string; secondary?: string }> = {
  overspent: { primary: 'raise', secondary: 'operations' },
  forecast_over: { primary: 'limit', secondary: 'why' },
  goal_behind: { primary: 'autotransfer' },
  recurring_unautomated: { primary: 'makeAuto' },
  growing_unlimited: { primary: 'setLimit' },
}
const label = (action: BudgetAction, which: Pressed) => {
  const key = which === 'primary' && action.code === 'goal_behind' && action.extra?.kind === 'goal' && action.extra.automated ? 'topUp' : LABELS[action.code][which]
  return key ? t(`budgetPage.todo.btn.${key}`) : undefined
}

const presetOf = (action: BudgetAction): RegularPreset => ({
  payee: action.subject_name ?? undefined,
  category: action.extra?.kind === 'recurring' ? (action.extra.category_id ?? undefined) : undefined,
  amount: action.amount ? String(Math.abs(Number(action.amount))) : undefined,
  day: action.extra?.kind === 'recurring' ? action.extra.day : undefined,
})

function press(action: BudgetAction, which: Pressed) {
  const subject = action.subject_id ?? ''
  if (action.code === 'overspent' && which === 'secondary') props.host.operations(subject)
  else if (action.code === 'forecast_over' && which === 'secondary') props.host.explain(subject)
  else if (action.code === 'goal_behind' && action.extra?.kind === 'goal' && action.extra.automated) props.host.goals()
  else if (action.code === 'goal_behind') {
    transferGoal.value = subject
    transferOpen.value = true
  } else if (action.code === 'recurring_unautomated') props.host.regular(presetOf(action))
  else props.host.limits(subject)
}
</script>

<template>
  <div class="grid min-w-0 gap-3" data-budget-todo data-tour="budget-todo">
    <SectionState :error="actions.error.value" :loading="actions.isPending.value" skeleton="list" compact @retry="actions.refetch()">
      <ul v-if="list.length" class="min-w-0 divide-y divide-border">
        <BudgetTodoRow
          v-for="action in visible"
          :key="`${action.code}:${action.subject_id}`"
          :action="action"
          :name="props.host.nameOf(action)"
          :currency="props.host.currency.value"
          :primary="label(action, 'primary') ?? ''"
          :secondary="label(action, 'secondary')"
          @primary="press(action, 'primary')"
          @secondary="press(action, 'secondary')"
          @dismiss="props.host.dismiss.mutate(action)"
        />
      </ul>
      <p v-else class="text-sm text-muted-foreground" data-todo-none>{{ t('budgetPage.todo.none') }}</p>
      <Button v-if="hidden && !all" variant="ghost" size="sm" class="justify-self-start" data-todo-more @click="all = true">
        {{ t('budgetPage.todo.more', { count: hidden }) }}
      </Button>
    </SectionState>
    <SaveShareDialog v-model:open="transferOpen" :preset-goal="transferGoal" />
  </div>
</template>
