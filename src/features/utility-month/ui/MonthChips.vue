<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue'
import { formatMonthKey } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'

import type { MonthStatus } from '../lib/month-calc'

/**
 * The last months as chips (mockup U3): the dot says how much of the month is paid — all, some, none — and a tap
 * switches the whole sheet to that month.
 */
const props = defineProps<{ statuses: { month: string; status: MonthStatus | null }[] }>()
const period = defineModel<string>({ required: true })

const root = ref<HTMLElement | null>(null)
/** The picked chip stays in view when the row is longer than the sheet is wide. */
const showPicked = () =>
  void nextTick(() => root.value?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'end' }))
onMounted(showPicked)
watch(period, showPicked)

const DOT: Record<MonthStatus, string> = { paid: 'bg-success', partly: 'bg-warning', none: 'bg-muted-foreground/40' }
const label = (month: string) => {
  const name = formatMonthKey(month, { month: 'short' }).replace('.', '')
  return `${name.charAt(0).toUpperCase()}${name.slice(1)}`
}
</script>

<template>
  <div ref="root" class="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-gutter:stable]" data-month-chips>
    <Button
      v-for="entry in props.statuses"
      :key="entry.month"
      type="button"
      variant="chip"
      size="chip"
      class="shrink-0 text-sm"
      :aria-pressed="entry.month === period"
      :data-month-chip="entry.month"
      :data-status="entry.status ?? undefined"
      @click="period = entry.month"
    >
      <span class="size-1.5 shrink-0 rounded-full" :class="entry.status ? DOT[entry.status] : 'bg-transparent'" aria-hidden="true" />
      {{ label(entry.month) }}
    </Button>
  </div>
</template>
