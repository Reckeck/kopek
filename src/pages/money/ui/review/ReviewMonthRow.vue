<script setup lang="ts">
import { Money } from '@/entities/currency'
import { chartMonth } from '@/shared/lib/chart-theme'
import { Button } from '@/shared/ui/button'

import type { ReviewMonthRow } from '../../lib/review-figures'

/** One month of R3 on a narrow block: its short name, the income bar over the spending bar (mandatory, then non-mandatory), what stayed. */
const props = defineProps<{ row: ReviewMonthRow; currency: string; picked: boolean; partialLabel: string }>()
const emit = defineEmits<{ open: [] }>()
const width = (share: number) => ({ width: `${share * 100}%` })
</script>

<template>
  <li class="min-w-0">
    <Button
      variant="row"
      class="h-auto min-h-11 w-full justify-start rounded-md px-1 py-1.5 font-normal"
      :class="props.picked && 'bg-accent'"
      :aria-pressed="props.picked"
      :data-review-month="props.row.label"
      @click="emit('open')"
    >
      <span class="grid w-full min-w-0 grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-x-3">
        <span class="truncate text-left text-sm text-muted-foreground capitalize" :title="props.row.partial ? props.partialLabel : undefined">
          {{ chartMonth(props.row.label) }}<template v-if="props.row.partial">*</template>
        </span>
        <span class="grid min-w-0 gap-1" :class="props.row.partial && 'opacity-60'" aria-hidden="true">
          <span class="h-1.5 rounded-sm bg-chart-income" :style="width(props.row.incomeBar)" />
          <span class="flex h-1.5 min-w-0 gap-px">
            <span class="rounded-l-sm bg-chart-actual" :style="width(props.row.mandatoryBar)" />
            <span class="rounded-r-sm bg-chart-reference" :style="width(props.row.flexibleBar)" />
          </span>
        </span>
        <span class="text-right text-sm tabular-nums">
          <Money :amount="props.row.net" :currency="props.currency" :decimals="0" compact signed colored />
        </span>
      </span>
    </Button>
  </li>
</template>
