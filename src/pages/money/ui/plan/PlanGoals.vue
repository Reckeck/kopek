<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'

import { GoalDialog } from '@/features/goal-edit'
import { Money } from '@/entities/currency'
import { call } from '@/shared/api/ipc'
import { useEntityNav } from '@/shared/lib/entity-link'
import { useFocusRow } from '@/shared/lib/use-focus-row'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { EntityMenu } from '@/shared/ui/entity-menu'
import { SectionState } from '@/shared/ui/section-state'

import { forecastMonth, goalPace } from '@/widgets/budget-sheets'
import { PaceBar } from '@/widgets/budget-sheets'
import BudgetCardHeader from '../BudgetCardHeader.vue'

/**
 * «Цели» (boards 439865, 439483; on the one Budget page, Q36): saved of the target, the bar with where the goal should
 * be by now, and how much a month brings it when. A row opens the goal's page; the head adds a goal.
 */
const { t } = useI18n()
const progress = useQuery({ queryKey: ['goal-progress'], queryFn: () => call<GoalProgress[]>('get_goal_progress') })

/** A goal row: the bar, where it should be by now, «по X в месяц — к январю 2028». */
const rows = computed(() =>
  (progress.data.value ?? [])
    .filter((entry) => entry.goal.active)
    .map((entry) => {
      const when = forecastMonth(entry.forecast)
      return {
        entry,
        value: Math.min(100, Math.max(0, Number(entry.pct))),
        pace: goalPace(entry),
        perMonth: entry.need_per_month ?? entry.goal.monthly_commitment,
        byWhen: when ? t(`budgetScreen.toMonth.${when.month}`, { year: when.year }) : null,
      }
    }),
)

/** «Все цели» of a goal's card (`?focus=<id>`) lands on its row. */
useFocusRow(() => !progress.isPending.value)
const createOpen = ref(false)
const nav = useEntityNav()
</script>

<template>
  <Card flush class="overflow-hidden" data-tour="plan-goals">
    <BudgetCardHeader :title="t('budgetScreen.goals')" :link="t('budgetScreen.add')" data-plan-goal @action="createOpen = true" />
    <SectionState
      :loading="progress.isPending.value"
      :error="progress.error.value"
      :empty="!rows.length"
      :empty-title="t('money.plan.noGoals')"
      :rows="2"
      @retry="progress.refetch()"
    >
      <ul class="divide-y divide-border">
        <EntityMenu v-for="{ entry, value, pace, perMonth, byWhen } in rows" :key="entry.goal.id" :target="{ kind: 'goal', id: entry.goal.id }" :title="entry.goal.name">
        <li>
          <Button
            variant="ghost"
            class="grid h-auto w-full justify-normal justify-items-stretch gap-2 rounded-none px-4 pt-2 pb-4 text-left font-normal whitespace-normal"
            data-goal-row
            :data-focus-row="entry.goal.id"
            @click="nav.open({ kind: 'goal', id: entry.goal.id })"
          >
            <span class="flex items-baseline justify-between gap-3">
              <span class="min-w-0 truncate text-base font-medium">{{ entry.goal.name }}</span>
              <i18n-t keypath="budgetScreen.goalOf" tag="span" class="shrink-0 text-sm text-muted-foreground">
                <!-- The target's mark names the currency for both, so the saved sum shows the number only. -->
                <template #saved><Money bare :amount="entry.saved" :currency="entry.goal.currency" :decimals="0" /></template>
                <template #target><Money :amount="entry.goal.target_amount" :currency="entry.goal.currency" :decimals="0" /></template>
              </i18n-t>
            </span>
            <PaceBar :value="value" tone="primary" :pace="pace" :label="entry.goal.name" />
            <span v-if="perMonth || byWhen" class="text-xs text-muted-foreground">
              <i18n-t v-if="perMonth" keypath="budgetScreen.perMonth">
                <template #amount><Money :amount="perMonth" :currency="entry.goal.currency" :decimals="0" /></template>
              </i18n-t>
              <template v-if="perMonth && byWhen"> — </template>
              <template v-if="byWhen">{{ t('budgetScreen.by', { month: byWhen }) }}</template>
            </span>
          </Button>
        </li>
        </EntityMenu>
      </ul>
    </SectionState>
    <GoalDialog v-model:open="createOpen" />
  </Card>
</template>
