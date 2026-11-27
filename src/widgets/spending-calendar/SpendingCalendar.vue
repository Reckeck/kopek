<script setup lang="ts">
import { computed, ref } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { formatWeekday } from '@/shared/lib/format'
import type { MonthRange } from '@/shared/lib/period'
import { localDate } from '@/shared/lib/planning'
import { cn } from '@/shared/lib/utils'
import { emptyTxFilter } from '@/shared/lib/tx-filter'
import { Card } from '@/shared/ui/card'
import { PeriodPicker } from '@/shared/ui/period-picker'

import { plannedByDay } from './spending-calendar.lib'
import CalendarAhead from './ui/CalendarAhead.vue'
import CalendarDayCard from './ui/CalendarDayCard.vue'
import CalendarDayCell from './ui/CalendarDayCell.vue'

/**
 * The list's second view (boards 375046, 374275): the month as a card of days, each with what it
 * left in money; beside it (under it on a phone) the chosen day's operations and what is still
 * ahead. The month's name goes to `toolbar` (the row of the switch) when the page gives one; it is
 * a button that opens the month picker (board 375046 has no arrows). With `aside` (a wide window in the section) the day
 * and «Впереди» go to that column, which starts at the switch's row; else they sit beside the grid, under it on a phone.
 */
const props = defineProps<{ filter?: TxFilter; toolbar?: string; aside?: string }>()

const today = localDate(new Date())
const month = ref(today.slice(0, 7))
const calendar = useQuery({
  queryKey: computed(() => ['calendar', month.value]),
  placeholderData: keepPreviousData,
  queryFn: () => call<CalendarMonth>('get_calendar', { month: month.value }),
})

const selected = ref(today)
const thisMonth: MonthRange = { from: today.slice(0, 7), to: today.slice(0, 7) }
/** The picker edits one month: a longer range picked there shows its last month. */
const range = computed<MonthRange>({
  get: () => ({ from: month.value, to: month.value }),
  set: (value) => {
    month.value = value.to
    selected.value = month.value === today.slice(0, 7) ? today : `${month.value}-01`
  },
})
/** Monday-first weekday names in the active language. */
const weekdays = computed(() => Array.from({ length: 7 }, (_unused, index) => formatWeekday(new Date(2024, 0, 1 + index), 'short')))
/** Empty places before the 1st, so it falls on its weekday. */
const lead = computed(() => {
  const [year, number] = month.value.split('-').map(Number)
  return (new Date(year, number - 1, 1).getDay() + 6) % 7
})
const length = computed(() => {
  const [year, number] = month.value.split('-').map(Number)
  return new Date(year, number, 0).getDate()
})

/** The chosen day with the list's filters, cut in the user's zone by the backend. */
const dayQuery = useQuery({
  // no placeholder: another day's operations under this day's title
  queryKey: computed(() => ['transactions', 'day', selected.value, props.filter]),
  queryFn: () =>
    call<Transaction[]>('list_transactions', {
      filter: { ...(props.filter ?? emptyTxFilter()), from: selected.value, to: selected.value },
    }),
})

const currency = computed(() => calendar.data.value?.currency ?? '')
const days = computed(() => calendar.data.value?.days ?? [])
const selectedDay = computed(() => days.value.find((day) => day.date === selected.value) ?? null)
/** What each day may spend from the chosen one on; past the last day, the month's latest known share. */
const perDay = computed(() => {
  if (selectedDay.value?.per_day_left) return selectedDay.value.per_day_left
  return [...days.value].reverse().find((day) => day.per_day_left !== null && !day.forecast)?.per_day_left ?? null
})
/** A day ahead shows what is planned on it at once (board 375046: `+30к`, `−900`): the upcoming items' sum. */
const planned = computed(() => plannedByDay(calendar.data.value?.upcoming ?? [], today))
const ahead = computed(() => (calendar.data.value?.upcoming ?? []).filter((item) => item.date > today).slice(0, 5))
</script>

<template>
  <!-- 24 px under the switch's row (board 375046); the section's rows keep 16 -->
  <div
    :class="cn('grid grid-cols-[minmax(0,1fr)] gap-4', props.toolbar && 'pt-2', !props.aside && 'lg:grid-cols-[minmax(0,1fr)_26.25rem] lg:items-start lg:gap-6')"
  >
    <Teleport defer :to="`#${props.toolbar}`" :disabled="!props.toolbar">
      <div class="flex min-w-0 flex-1 items-center gap-3 lg:col-span-2">
        <span class="contents" data-calendar-month>
          <PeriodPicker
            v-model="range"
            :default-range="thisMonth"
            look="title"
          />
        </span>
      </div>
    </Teleport>

    <!-- Weekdays 24 px, weeks of 56 px cells 2 px apart, no gap between columns (board 375046). -->
    <Card flush class="px-4 pb-3" data-tour="calendar-grid">
      <div class="grid grid-cols-7 gap-y-0.5">
        <div v-for="name in weekdays" :key="name" class="flex h-6 items-center justify-center text-xs text-tertiary capitalize">{{ name }}</div>
        <div v-for="index in lead" :key="`lead-${index}`" />
        <template v-if="days.length">
          <CalendarDayCell
            v-for="day in days"
            :key="day.date"
            :day="day"
            :today="today"
            :planned="planned.get(day.date) ?? null"
            :selected="selected === day.date"
            @pick="selected = day.date"
          />
        </template>
        <template v-else><div v-for="index in length" :key="`wait-${index}`" class="h-14" /></template>
      </div>
    </Card>

    <Teleport defer :to="`#${props.aside}`" :disabled="!props.aside">
      <div class="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
        <CalendarDayCard :date="selected" :currency="currency" :per-day="perDay" :transactions="dayQuery.data.value" />
        <!-- after the day's rows: the rows arriving do not push it (rule 17) -->
        <CalendarAhead v-if="ahead.length && dayQuery.data.value" :items="ahead" />
      </div>
    </Teleport>
  </div>
</template>
