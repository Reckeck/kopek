<script setup lang="ts">
import { Money } from '@/entities/currency'
import { chartMonth } from '@/shared/lib/chart-theme'
import { Button } from '@/shared/ui/button'

import type { ReviewMonthRow } from '../../lib/review-figures'

/** One month of R3 on a wide block: the income bar beside the spending bar (mandatory under non-mandatory), its name and what stayed. */
const props = defineProps<{ row: ReviewMonthRow; currency: string; picked: boolean; partialLabel: string }>()
const emit = defineEmits<{ open: [] }>()
const height = (share: number) => ({ height: `${share * 100}%` })
</script>

<template>
  <li class="flex min-w-0 flex-1">
    <Button
      variant="row"
      class="h-auto w-full min-w-0 flex-col items-stretch gap-1 rounded-md px-1 py-2 font-normal"
      :class="props.picked && 'bg-accent'"
      :aria-pressed="props.picked"
      :data-review-month-column="props.row.label"
      @click="emit('open')"
    >
      <span class="flex h-32 items-end justify-center gap-1" :class="props.row.partial && 'opacity-60'" aria-hidden="true">
        <span class="w-2.5 rounded-t-sm bg-chart-income" :style="height(props.row.incomeBar)" />
        <span class="flex h-full w-2.5 flex-col-reverse gap-px">
          <span class="bg-chart-actual" :style="height(props.row.mandatoryBar)" />
          <span class="rounded-t-sm bg-chart-reference" :style="height(props.row.flexibleBar)" />
        </span>
      </span>
      <span class="truncate text-center text-xs text-muted-foreground capitalize" :title="props.row.partial ? props.partialLabel : undefined">
        {{ chartMonth(props.row.label) }}<template v-if="props.row.partial">*</template>
      </span>
      <span class="truncate text-center text-xs tabular-nums">
        <Money :amount="props.row.net" :currency="props.currency" :decimals="0" compact signed colored />
      </span>
    </Button>
  </li>
</template>
