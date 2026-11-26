<script setup lang="ts">
import { computed, ref } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { formatWeekday } from '@/shared/lib/format'
import type { MonthRange } from '@/shared/lib/period'
import { localDate } from '@/shared/lib/planning'
import { emptyTxFilter } from '@/shared/lib/tx-filter'
import { Card } from '@/shared/ui/card'
import { PeriodPicker } from '@/shared/ui/period-picker'

import CalendarAhead from './ui/CalendarAhead.vue'
import CalendarDayCard from './ui/CalendarDayCard.vue'
import CalendarDayCell from './ui/CalendarDayCell.vue'

/**
 * The list's second view (boards 375046, 374275): the month as a card of days, each with what it
 * left in money; beside it (under it on a phone) the chosen day's operations and what is still
 * ahead. The month's name goes to `toolbar` (the row of the switch) when the page gives one; it is
 * a button that opens the month picker (board 375046 has no arrows).
 */
const props = defineProps<{ filter?: TxFilter; toolbar?: string }>()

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
const ahead = computed(() => (calendar.data.value?.upcoming ?? []).filter((item) => item.date > today).slice(0, 5))
</script>

<template>
  <div class="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-5 lg:items-start">
    <Teleport defer :to="`#${props.toolbar}`" :disabled="!props.toolbar">
      <div class="flex min-w-0 flex-1 items-center gap-3 lg:col-span-5">
        <span class="contents" data-calendar-month>
          <PeriodPicker
            v-model="range"
            :default-range="thisMonth"
            look="chip"
            trigger-class="border-0 bg-transparent px-0 text-base font-medium capitalize hover:bg-transparent"
          />
        </span>
      </div>
    </Teleport>

    <Card flush class="p-3 lg:col-span-3" data-tour="calendar-grid">
      <div class="grid grid-cols-7 gap-1">
        <div v-for="name in weekdays" :key="name" class="pb-1 text-center text-xs text-muted-foreground capitalize">{{ name }}</div>
        <div v-for="index in lead" :key="`lead-${index}`" />
        <template v-if="days.length">
          <CalendarDayCell
            v-for="day in days"
            :key="day.date"
            :day="day"
            :today="today"
            :selected="selected === day.date"
            @pick="selected = day.date"
          />
        </template>
        <template v-else><div v-for="index in length" :key="`wait-${index}`" class="min-h-14" /></template>
      </div>
    </Card>

    <div class="grid grid-cols-[minmax(0,1fr)] gap-4 lg:col-span-2">
      <CalendarDayCard :date="selected" :currency="currency" :per-day="perDay" :transactions="dayQuery.data.value" />
      <!-- after the day's rows: the rows arriving do not push it (rule 17) -->
      <CalendarAhead v-if="ahead.length && dayQuery.data.value" :items="ahead" />
    </div>
  </div>
</template>
