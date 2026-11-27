<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatDayMonth, formatWeekday, numberFormat } from '@/shared/lib/format'
import { localDate } from '@/shared/lib/planning'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'

import { heatLevel, weekdayIndex, weekdayRatio } from '../lib/day-heat'

/**
 * The day over its month (board 409200): «Суббота, 14 ноября», what it spent, how that compares with the
 * usual day of its weekday and the day's limit; the month as a heat map (the shown day ringed, today
 * outlined, a dot on a day something is planned) with its scale. Another day opens the same screen (`pick`).
 */
const props = defineProps<{ month: CalendarMonth; date: string }>()
const emit = defineEmits<{ pick: [date: string] }>()
const { t } = useI18n()

const today = localDate(new Date())
const spentOf = (day: CalendarDay) => Number(day.spent)
const days = computed(() => props.month.days)
const max = computed(() => Math.max(0, ...days.value.map(spentOf)))
const shown = computed(() => days.value.find((day) => day.date === props.date) ?? null)
const spent = computed(() => (shown.value ? spentOf(shown.value) : 0))
const limit = computed(() => (props.month.allowance === null ? null : Number(props.month.allowance)))
const over = computed(() => limit.value !== null && spent.value > limit.value)
const ratio = computed(() => weekdayRatio(days.value.map((day) => ({ date: day.date, spent: spentOf(day) })), props.date, today))
const compare = computed(() => {
  const value = ratio.value
  // Nothing spent: no comparison to make.
  if (!value) return null
  const weekday = t(`dayScreen.weekdayOf.${weekdayIndex(props.date)}`)
  if (value >= 1.5) return t('dayScreen.timesMore', { times: numberFormat({ maximumFractionDigits: 1 }).format(value), weekday })
  if (value <= 0.67 && value > 0) return t('dayScreen.timesLess', { times: numberFormat({ maximumFractionDigits: 1 }).format(1 / value), weekday })
  return t('dayScreen.usual', { weekday })
})
const heading = computed(() => {
  const weekday = formatWeekday(props.date, 'long')
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}, ${formatDayMonth(`${props.date}T12:00:00`)}`
})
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
    day.date === props.date && (over.value ? 'ring-2 ring-destructive ring-inset' : 'ring-2 ring-primary ring-inset'),
  )
}
</script>

<template>
  <Card flush class="grid gap-3 p-5" data-day-heat data-tour="day-heat">
    <div class="grid gap-0.5">
      <p class="text-sm text-muted-foreground">{{ heading }}</p>
      <p class="figure truncate"><Money :amount="spent" :currency="props.month.currency" :decimals="0" :convert="false" /></p>
      <p v-if="compare || limit !== null" class="text-sm" :class="over ? 'text-destructive' : 'text-muted-foreground'" data-day-compare>
        <template v-if="compare">{{ compare }}</template>
        <template v-if="compare && limit !== null"> · </template>
        <template v-if="limit !== null">
          {{ t('dayScreen.limit') }} <Money :amount="limit" :currency="props.month.currency" :decimals="0" :convert="false" />
        </template>
      </p>
    </div>
    <div class="grid grid-cols-7 gap-1.5">
      <div v-for="name in weekdays" :key="name" class="text-center text-xs text-muted-foreground capitalize">{{ name }}</div>
      <div v-for="index in lead" :key="`lead-${index}`" />
      <Button
        v-for="day in props.month.days"
        :key="day.date"
        variant="ghost"
        size="block"
        :class="cellClass(day)"
        :aria-pressed="day.date === props.date"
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
        <Money :amount="max" :currency="props.month.currency" :decimals="0" :convert="false" />
      </span>
      <span class="flex items-center gap-1.5"><span class="size-1 rounded-full bg-muted-foreground" aria-hidden="true" />{{ t('dayScreen.planned') }}</span>
    </div>
  </Card>
</template>
