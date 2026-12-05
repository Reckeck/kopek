<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'

import { Money } from '@/entities/currency'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'

import { type GoalStatus, goalStatus } from '../lib/sheets-view'
import { forecastMonth, goalPace } from '../lib/plan-view'
import PaceBar from './PaceBar.vue'
import GoalSheetChart from './GoalSheetChart.vue'

/**
 * A goal of the sheet (mockup «Цели»): its name and status chip, saved of the target with what a month needs and when,
 * the bar with where it should stand by now. The featured (first behind) goal draws its projection and the two secondary buttons (the sheet's one primary is «Новая цель»):
 * the name opens the goal's screen; «Отложить» puts money aside, «Автоперевод» sets up the share of income that goes to it.
 */
const props = defineProps<{ progress: GoalProgress; featured: boolean; canTopUp: boolean }>()
const emit = defineEmits<{ topUp: []; autopay: [] }>()
const { t } = useI18n()

const goal = computed(() => props.progress.goal)
const status = computed<GoalStatus>(() => goalStatus(props.progress))
const BADGE = { ok: 'success', behind: 'destructive', paused: 'neutral' } as const
const need = computed(() => props.progress.need_per_month ?? goal.value.monthly_commitment)
const when = computed(() => forecastMonth(goal.value.deadline ?? props.progress.forecast))
const value = computed(() => Math.min(100, Math.max(0, Number(props.progress.pct))))
</script>

<template>
  <div class="grid gap-2 py-3.5" :data-focus-row="goal.id" :data-goal-sheet-row="goal.id" :data-goal-status="status.kind">
    <div class="flex items-baseline justify-between gap-3">
      <RouterLink :to="{ name: 'money-goal', params: { id: goal.id } }" class="min-w-0 truncate text-base font-semibold hover:underline" data-goal-row>
        {{ goal.name }}
      </RouterLink>
      <Badge :variant="BADGE[status.kind]" class="shrink-0" data-goal-chip>
        <template v-if="status.kind === 'behind'">
          <i18n-t keypath="budgetSheets.goals.behind" tag="span">
            <template #amount><Money :amount="String(Math.round(status.lag))" :currency="goal.currency" :decimals="0" /></template>
          </i18n-t>
        </template>
        <template v-else>{{ t(`budgetSheets.goals.${status.kind}`) }}</template>
      </Badge>
    </div>
    <p class="text-xs text-muted-foreground tabular-nums">
      <i18n-t keypath="budgetSheets.goals.of" tag="span">
        <template #saved><Money bare :amount="progress.saved" :currency="goal.currency" :decimals="0" /></template>
        <template #target><Money :amount="goal.target_amount" :currency="goal.currency" :decimals="0" /></template>
      </i18n-t>
      <template v-if="need && status.kind !== 'paused'">
        ·
        <i18n-t keypath="budgetSheets.goals.need" tag="span">
          <template #amount><Money :amount="need" :currency="goal.currency" :decimals="0" /></template>
        </i18n-t>
      </template>
      <template v-if="when && status.kind !== 'paused'"> · {{ t('budgetSheets.goals.by', { month: t(`budgetScreen.toMonth.${when.month}`, { year: when.year }) }) }}</template>
    </p>
    <template v-if="props.featured">
      <GoalSheetChart :goal-id="goal.id" :aria-label="t('budgetSheets.goals.chart', { name: goal.name })" data-goal-sheet-chart />
      <div class="flex gap-2">
        <Button variant="outline" class="h-10 flex-1" :disabled="!props.canTopUp" data-goal-sheet-topup @click="emit('topUp')">{{ t('budgetSheets.goals.topUp') }}</Button>
        <Button variant="outline" class="h-10 flex-1" data-goal-sheet-autopay @click="emit('autopay')">{{ t('budgetSheets.goals.autopay') }}</Button>
      </div>
    </template>
    <PaceBar v-else :value="value" tone="primary" :pace="goalPace(progress)" :label="goal.name" />
  </div>
</template>
