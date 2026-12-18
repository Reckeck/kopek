<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { Button } from '@/shared/ui/button'
import { interactiveVariants } from '@/shared/ui/interactive'
import { ProgressBar } from '@/shared/ui/progress-bar'

import { fillPct } from '../../lib/flow-view'
import type { SavingsRow } from '../../lib/month-blocks'

/**
 * One goal or pot of «Отложено»: its name, «saved of plan» this month and a bar of it. A goal's row opens the goal
 * (`goal`); a row without a goal (the fund, an envelope) opens its detail in the page's panel (`pick`).
 */
const props = defineProps<{ row: SavingsRow; currency: string; goal: string | null; selected: boolean }>()
const emit = defineEmits<{ pick: [] }>()
const { t } = useI18n()

const name = computed(() => props.row.name || t(`monthFlow.source.${props.row.source}`))
const OVERLAY = 'absolute inset-0 h-auto w-full rounded-none'
</script>

<template>
  <li class="relative grid min-h-12 gap-1.5 px-3 py-2" :class="props.selected && 'bg-accent'" :data-savings-row="props.row.key">
    <RouterLink
      v-if="props.goal"
      :to="{ name: 'money-goal', params: { id: props.goal } }"
      :class="[OVERLAY, interactiveVariants({ kind: 'overlay' })]"
      :aria-label="name"
      data-savings-goal
    />
    <Button v-else variant="row" :class="OVERLAY" :aria-label="name" :aria-pressed="props.selected" data-savings-pick @click="emit('pick')" />
    <div class="pointer-events-none flex min-w-0 items-baseline justify-between gap-3 text-sm">
      <span class="min-w-0 truncate font-medium" data-savings-name>{{ name }}</span>
      <i18n-t v-if="props.row.planned !== null" keypath="monthBudget.savings.ofPlan" tag="span" class="shrink-0 text-muted-foreground tabular-nums" data-savings-amount>
        <template #actual><Money class="font-medium text-foreground" :amount="props.row.actual" :currency="props.currency" :decimals="0" bare /></template>
        <template #planned><Money :amount="props.row.planned" :currency="props.currency" :decimals="0" /></template>
      </i18n-t>
      <Money v-else class="shrink-0 font-medium tabular-nums" :amount="props.row.actual" :currency="props.currency" :decimals="0" data-savings-amount />
    </div>
    <ProgressBar v-if="props.row.planned !== null" class="pointer-events-none" size="sm" :value="fillPct(props.row.actual, props.row.planned)" />
  </li>
</template>
