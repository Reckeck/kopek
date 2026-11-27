<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatDayMonth, formatWeekday } from '@/shared/lib/format'
import { localDate } from '@/shared/lib/planning'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'

import { heatLevel, weekdayIndex } from '../lib/day-heat'

/**
 * A month of spending as a heat map (boards 409200, 475205): weekdays, a cell per day shaded by what it spent (today
 * outlined, the `selected` day ringed, a dot on a day ahead with something planned), then the scale. A cell emits `pick`.
 * `tight`: the 4 px gaps of the pace board instead of 6.
 */
const props = defineProps<{ month: CalendarMonth; selected?: string | null; over?: boolean; tight?: boolean }>()
const emit = defineEmits<{ pick: [date: string] }>()
const { t } = useI18n()

const today = localDate(new Date())
const spentOf = (day: CalendarDay) => Number(day.spent)
const max = computed(() => Math.max(0, ...props.month.days.map(spentOf)))
const planned = computed(() => new Set(props.month.upcoming.map((item) => localDate(new Date(item.date)))))
const lead = computed(() => weekdayIndex(`${props.month.month}-01`))
const weekdays = computed(() => Array.from({ length: 7 }, (_unused, index) => formatWeekday(new Date(2024, 0, 1 + index), 'short')))
const HEAT = ['bg-chart-heat-0', 'bg-chart-heat-1', 'bg-chart-heat-2', 'bg-chart-heat-3', 'bg-chart-heat-4']

function cellClass(day: CalendarDay) {
  const ahead = day.date > today
  const level = ahead ? 0 : heatLevel(spentOf(day), max.value)
  return cn(
    'relative h-10 min-w-0 items-start justify-start rounded-md border border-transparent p-1 text-xs font-medium tabular-nums',
    ahead ? 'border-border bg-card' : HEAT[level],
    level >= 3 && 'text-background',
    // Rings inside the cell: marking a day moves nothing (rule 17).
    day.date === today && 'ring-2 ring-foreground ring-inset',
    day.date === props.selected && (props.over ? 'ring-2 ring-destructive ring-inset' : 'ring-2 ring-primary ring-inset'),
  )
}
</script>

<template>
  <div class="grid gap-3">
    <div class="grid grid-cols-7" :class="props.tight ? 'gap-1' : 'gap-1.5'">
      <div v-for="name in weekdays" :key="name" class="text-center text-xs text-muted-foreground capitalize">{{ name }}</div>
      <div v-for="index in lead" :key="`lead-${index}`" />
      <Button
        v-for="day in props.month.days"
        :key="day.date"
        variant="ghost"
        size="block"
        :class="cellClass(day)"
        :aria-pressed="props.selected === undefined ? undefined : day.date === props.selected"
        :aria-current="day.date === today ? 'date' : undefined"
        :aria-label="formatDayMonth(`${day.date}T12:00:00`)"
        data-day-heat-cell
        @click="emit('pick', day.date)"
      >
        {{ Number(day.date.slice(8)) }}
        <span v-if="day.date > today && planned.has(day.date)" class="absolute right-1 bottom-1 size-1 rounded-full bg-muted-foreground" aria-hidden="true" />
      </Button>
    </div>
    <div class="flex items-center justify-between gap-3 text-xs text-muted-foreground">
      <span class="flex items-center gap-1.5">
        <Money :amount="0" :currency="props.month.currency" :decimals="0" :convert="false" />
        <span v-for="tone in HEAT" :key="tone" class="h-2 w-3.5 rounded-sm" :class="tone" aria-hidden="true" />
        <slot name="max" :max="max"><Money :amount="max" :currency="props.month.currency" :decimals="0" :convert="false" /></slot>
      </span>
      <span class="flex items-center gap-1.5"><span class="size-1 rounded-full bg-muted-foreground" aria-hidden="true" />{{ t('dayScreen.planned') }}</span>
    </div>
  </div>
</template>
