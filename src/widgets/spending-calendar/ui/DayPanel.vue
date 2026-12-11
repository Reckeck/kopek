<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ChevronRight } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { formatDayMonth, formatWeekday, numberFormat } from '@/shared/lib/format'

import { weekdayIndex, weekdayRatio } from '../lib/day-heat'
import CalendarAhead from './CalendarAhead.vue'
import DayShares from './DayShares.vue'
import { CARD_HEAD_LINK } from '@/shared/ui/card'

/**
 * The chosen day in the calendar's panel (boards 375046 and 409200 in one, owner 27.11: no separate day page):
 * «Суббота, 14 ноября», what it spent, how that compares with the usual day of its weekday and the day's limit, what
 * each day may still spend («можно 802 ›», the month's rest); a day ahead lists what is planned on it; then
 * the day's operations — the page's operations feed in the `operations` slot, cut to the day and nothing else, like
 * the cell counts them (`tx_count`, Q101: no list filter) — then my shares of shared events the day spent with no operation of mine.
 */
const props = defineProps<{
  date: string
  today: string
  month: CalendarMonth | undefined
  day: CalendarDay | null
}>()
defineSlots<{ operations?(scope: { date: string }): unknown }>()
const { t } = useI18n()

const currency = computed(() => props.month?.currency ?? '')
const ahead = computed(() => props.date > props.today)
const spent = computed(() => Number(props.day?.spent ?? 0))
const limit = computed(() => (props.month?.allowance == null ? null : Number(props.month.allowance)))
const over = computed(() => !ahead.value && limit.value !== null && Number(props.day?.daily ?? 0) > limit.value)
const perDay = computed(() => props.day?.per_day_left ?? null)
const planned = computed(() => (props.month?.upcoming ?? []).filter((item) => item.date === props.date))
const heading = computed(() => {
  const weekday = formatWeekday(props.date, 'long')
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}, ${formatDayMonth(`${props.date}T12:00:00`)}`
})
const compare = computed(() => {
  if (ahead.value || !props.month) return null
  const days = props.month.days.map((entry) => ({ date: entry.date, spent: Number(entry.spent) }))
  const ratio = weekdayRatio(days, props.date, props.today)
  if (!ratio) return null
  const weekday = t(`dayScreen.weekdayOf.${weekdayIndex(props.date)}`)
  const times = (value: number) => numberFormat({ maximumFractionDigits: 1 }).format(value)
  if (ratio >= 1.5) return t('dayScreen.timesMore', { times: times(ratio), weekday })
  if (ratio <= 0.67) return t('dayScreen.timesLess', { times: times(1 / ratio), weekday })
  return t('dayScreen.usual', { weekday })
})
const shares = computed(() => props.day?.shared ?? [])
</script>

<template>
  <div class="grid min-w-0 grid-cols-[minmax(0,1fr)]" data-calendar-day-panel data-tour="calendar-day">
    <div class="grid gap-0.5 px-4 pt-4 pr-14 pb-3">
      <p class="text-sm text-muted-foreground" data-calendar-day-title>{{ heading }}</p>
      <!-- A day whose refunds outweigh its spending got money back: a plus, as in its cell. -->
      <p v-if="!ahead" class="figure truncate">
        <Money :amount="Math.abs(spent)" :flow="spent < 0 ? 'income' : undefined" :currency="currency" :decimals="0" :at="`${props.date}T12:00:00Z`" />
      </p>
      <p v-if="compare || (limit !== null && !ahead)" class="text-sm" :class="over ? 'text-destructive' : 'text-muted-foreground'" data-day-compare>
        <template v-if="compare">{{ compare }}</template>
        <template v-if="compare && limit !== null"> · </template>
        <template v-if="limit !== null">{{ t('dayScreen.limit') }} <Money :amount="limit" :currency="currency" :decimals="0" :convert="false" /></template>
      </p>
      <RouterLink
        v-if="perDay !== null"
        :to="{ name: 'money' }"
        :class="[CARD_HEAD_LINK, 'mt-1 w-fit font-medium']"
        data-tour="calendar-balance"
      >
        {{ t('calendar.canToday') }}&nbsp;<Money :amount="perDay" :decimals="0" :currency="currency" :convert="false" />
        <ChevronRight class="size-4" />
      </RouterLink>
    </div>
    <CalendarAhead v-if="planned.length" :items="planned" :title="t('monthCalendar.plannedOnDay')" bare />
    <template v-if="!ahead">
      <div class="border-t border-border" data-day-ops><slot name="operations" :date="props.date" /></div>
      <DayShares v-if="shares.length" :shares="shares" :currency="currency" />
    </template>
  </div>
</template>
