<script setup lang="ts">
import { computed } from 'vue'
import { formatMonthKey } from '@/shared/lib/format'

/**
 * Six months of one category as bars, the oldest first; the last bar is the shown month: what is spent so far solid and
 * the rest of its forecast as an outline. A dashed line is the limit, a bar over it turns red.
 */
const props = defineProps<{ months: string[]; values: number[]; spent: number; limit: number | null }>()

const top = computed(() => Math.max(1, props.limit ?? 0, ...props.values))
const share = (value: number) => `${Math.min(100, (value / top.value) * 100)}%`
const label = (month: string) => formatMonthKey(month, { month: 'short' }).replace('.', '')
const bars = computed(() =>
  props.values.map((value, index) => {
    const current = index === props.values.length - 1
    return {
      month: props.months[index] ?? String(index),
      current,
      value,
      solid: current ? Math.min(props.spent, value) : value,
      over: props.limit !== null && value > props.limit,
    }
  }),
)
</script>

<template>
  <div class="relative h-32 pt-1" data-month-bars>
    <div class="absolute inset-x-0 top-1 bottom-5 flex items-end gap-2">
      <div v-for="bar in bars" :key="bar.month" class="relative flex h-full flex-1 items-end">
        <div
          class="relative w-full rounded-t-sm"
          :class="[bar.over ? 'bg-destructive' : 'bg-muted-foreground', bar.current && 'bg-transparent ring-1 ring-inset ring-border']"
          :style="{ height: share(bar.value) }"
        >
          <div
            v-if="bar.current"
            class="absolute inset-x-0 bottom-0 rounded-t-sm"
            :class="bar.over ? 'bg-destructive' : 'bg-muted-foreground'"
            :style="{ height: `${bar.value > 0 ? Math.min(100, (bar.solid / bar.value) * 100) : 0}%` }"
          />
        </div>
      </div>
      <div
        v-if="props.limit !== null"
        class="pointer-events-none absolute inset-x-0 border-t border-dashed border-strong"
        :style="{ bottom: share(props.limit) }"
        data-month-bars-limit
      />
    </div>
    <div class="absolute inset-x-0 bottom-0 flex gap-2 text-2xs text-muted-foreground">
      <span v-for="bar in bars" :key="bar.month" class="flex-1 text-center">{{ label(bar.month) }}</span>
    </div>
  </div>
</template>
