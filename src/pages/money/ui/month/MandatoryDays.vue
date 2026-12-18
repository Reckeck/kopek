<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'

/**
 * M4's day strip: the days `from`…`to` of the month, a day with payments still due marked with their sum (compact).
 * `today`: the running month's day, outlined; `null` for a month ahead.
 */
const props = defineProps<{ days: Record<number, number>; from: number; to: number; today: number | null; currency: string }>()
const { t } = useI18n()

const cells = computed(() =>
  Array.from({ length: Math.max(0, props.to - props.from + 1) }, (_, index) => {
    const day = props.from + index
    return { day, due: props.days[day] ?? null }
  }),
)
</script>

<template>
  <ol class="flex min-w-0 flex-wrap gap-1 px-1" :aria-label="t('monthBudget.mandatory.days')" data-mandatory-days>
    <li
      v-for="cell in cells"
      :key="cell.day"
      :class="[
        'flex h-11 min-w-9 flex-col items-center justify-center rounded-md px-1 text-xs tabular-nums',
        cell.due === null ? 'text-muted-foreground' : 'bg-accent font-medium text-foreground',
        cell.day === props.today && 'ring-1 ring-primary',
      ]"
      :data-mandatory-day="cell.day"
      :data-mandatory-due="cell.due === null ? undefined : true"
    >
      <span>{{ cell.day }}</span>
      <Money v-if="cell.due !== null" class="text-2xs" :amount="cell.due" :currency="props.currency" :decimals="0" compact bare />
    </li>
  </ol>
</template>
