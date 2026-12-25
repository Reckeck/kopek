<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'

import { Money } from '@/entities/currency'
import { call } from '@/shared/api/ipc'
import { Card } from '@/shared/ui/card'

import type { SavingsBlock } from '../../lib/month-blocks'
import { savingsGoalId } from '../../lib/savings-goal'
import type { BudgetPage } from '../../model/use-budget-page'
import SavingsRing from './SavingsRing.vue'
import SavingsRow from './SavingsRow.vue'

/**
 * M5, «Отложено»: the ring «saved of plan» (none without a plan) and one row per goal or pot; a goal's row opens the
 * goal, the others their detail in the page's panel (a sheet on a phone). The page hides the block without goals and plan.
 */
const props = defineProps<{ page: BudgetPage; flow: MonthFlow; block: SavingsBlock }>()
const { t } = useI18n()

const goals = useQuery({
  queryKey: ['goals'],
  queryFn: () => call<Goal[]>('list_goals'),
  placeholderData: (previous) => previous,
})
const goalOf = (key: string) => savingsGoalId(key, goals.data.value ?? [])
const currency = computed(() => props.flow.currency)
</script>

<template>
  <Card class="grid min-w-0 content-start gap-3" data-month-savings data-tour="month-savings">
    <div class="flex min-w-0 items-center gap-3">
      <SavingsRing v-if="props.block.ring !== null" :share="props.block.ring" />
      <div class="grid min-w-0 gap-0.5">
        <h2 class="text-sm font-semibold tracking-wide uppercase" data-savings-title>{{ t('monthBudget.savings.title') }}</h2>
        <i18n-t v-if="props.block.planned > 0" keypath="monthBudget.savings.ofPlan" tag="p" class="truncate text-sm text-muted-foreground" data-savings-total>
          <template #actual><Money class="font-medium text-foreground" :amount="props.block.actual" :currency="currency" :decimals="0" bare /></template>
          <template #planned><Money :amount="props.block.planned" :currency="currency" :decimals="0" /></template>
        </i18n-t>
        <p v-else class="text-sm font-medium" data-savings-total><Money :amount="props.block.actual" :currency="currency" :decimals="0" /></p>
      </div>
    </div>
    <ul v-if="props.block.goals.length" class="divide-y divide-border overflow-hidden rounded-md border border-border" data-savings-rows>
      <SavingsRow
        v-for="row in props.block.goals"
        :key="row.key"
        :row="row"
        :currency="currency"
        :goal="goalOf(row.key)"
        :selected="props.page.selected.value === row.key"
        @pick="props.page.pick(row.key)"
      />
    </ul>
  </Card>
</template>
