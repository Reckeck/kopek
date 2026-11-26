<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { budgetBar } from '@/widgets/budget-list'
import { Money } from '@/entities/currency'

import PaceBar from './PaceBar.vue'

/** A category against its limit (boards 439638, 439319): name, spent «из» limit, the pace bar, what is left or over.
 * `pace` is the month's tick (`monthElapsed`), one for the whole screen. */
const props = defineProps<{ budget: Budget; status: BudgetStatus | null; name: string; pace: number }>()
const { t } = useI18n()

const bar = computed(() => budgetBar(Number(props.status?.used ?? 0), props.budget.warn))
const remaining = computed(() => Number(props.status?.remaining ?? props.budget.limit))
</script>

<template>
  <div class="grid gap-2 px-4 py-3" :data-focus-row="props.budget.id" data-budget-row>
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
