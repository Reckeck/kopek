<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatDayMonth, formatWeekday, numberFormat } from '@/shared/lib/format'
import { localDate } from '@/shared/lib/planning'
import { Card } from '@/shared/ui/card'

import { weekdayIndex, weekdayRatio } from '../lib/day-heat'
import MonthHeatGrid from './MonthHeatGrid.vue'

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

</script>

<template>
  <Card flush class="p-5" data-day-heat data-tour="day-heat">
    <!-- the card's content box: the 12 px between the figure and the map is its gap (board 409200) -->
    <div class="grid gap-3">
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
      <MonthHeatGrid :month="props.month" :selected="props.date" :over="over" @pick="emit('pick', $event)" />
    </div>
  </Card>
</template>
