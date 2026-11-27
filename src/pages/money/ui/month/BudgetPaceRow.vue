<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'

import { budgetBar } from '@/widgets/budget-list'
import { Money } from '@/entities/currency'
import { Button } from '@/shared/ui/button'

import PaceBar from './PaceBar.vue'

/** A category against its limit (boards 439638, 439319): name, spent «из» limit, the pace bar, what is left or over.
 * `pace` is the month's tick (`monthElapsed`), one for the whole screen; `month` a closed month the row's link carries. */
const props = defineProps<{ budget: Budget; status: BudgetStatus | null; name: string; pace: number; month?: string }>()
const { t } = useI18n()

const bar = computed(() => budgetBar(Number(props.status?.used ?? 0), props.budget.warn))
const remaining = computed(() => Number(props.status?.remaining ?? props.budget.limit))
/** A category's row opens its month (board 475463); a wallet's limit has no such screen. */
const category = computed(() => {
  const target = props.budget.target
  return typeof target === 'object' && 'category' in target ? target.category : null
})
</script>

<template>
  <div class="relative grid gap-2 px-4 py-3" :data-focus-row="props.budget.id" data-budget-row>
    <Button v-if="category" as-child variant="ghost" size="block" class="absolute inset-0 rounded-none p-0 hover:bg-transparent">
      <RouterLink :to="{ name: 'money-category', params: { key: category }, query: props.month ? { month: props.month } : {} }" :aria-label="props.name" data-budget-row-open />
    </Button>
    <div class="flex items-baseline gap-2">
      <p class="min-w-0 flex-1 truncate text-base font-medium">{{ props.name }}</p>
      <Money class="shrink-0 text-base font-medium" :amount="props.status?.spent ?? '0'" :currency="props.budget.currency" :decimals="0" />
      <span class="shrink-0 text-sm text-muted-foreground tabular-nums">
        {{ t('budgetScreen.of') }} <Money :amount="props.budget.limit" :currency="props.budget.currency" :decimals="0" />
      </span>
    </div>
    <PaceBar :value="bar.value" :tone="bar.tone" :pace="props.pace" :label="props.name" />
    <p class="text-xs tabular-nums" :class="remaining < 0 ? 'text-destructive' : 'text-muted-foreground'">
      {{ t(remaining < 0 ? 'budgetScreen.over' : 'budgetScreen.left') }}
      <Money :amount="String(Math.abs(remaining))" :currency="props.budget.currency" :decimals="0" />
    </p>
  </div>
</template>
