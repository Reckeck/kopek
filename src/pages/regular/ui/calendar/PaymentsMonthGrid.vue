<script setup lang="ts">
import { computed } from 'vue'

import { formatWeekday } from '@/shared/lib/format'

import { leadDays, markedDays, monthDays } from '../../lib/payments-calendar'
import { sumsByDay } from '../../lib/month-ahead'
import PaymentsDayCell from './PaymentsDayCell.vue'

/**
 * The month of the payments calendar (board 478478): Monday-first weekday heads, then a cell per day with what is
 * planned on it. A cell emits `pick`.
 */
const props = defineProps<{ month: string; today: string; selected: string; items: readonly UpcomingItem[] }>()
const emit = defineEmits<{ pick: [date: string] }>()

const weekdays = computed(() => Array.from({ length: 7 }, (_unused, index) => formatWeekday(new Date(2024, 0, 1 + index), 'short')))
const days = computed(() => monthDays(props.month))
const lead = computed(() => leadDays(props.month))
const sums = computed(() => sumsByDay(props.items))
const marked = computed(() => markedDays(props.items, sums.value))
</script>

<template>
  <div class="grid grid-cols-7 gap-y-0.5 pt-4" data-payments-grid>
    <div v-for="name in weekdays" :key="name" class="flex h-6 items-center justify-center text-xs text-tertiary capitalize">{{ name }}</div>
    <div v-for="index in lead" :key="`lead-${index}`" />
    <PaymentsDayCell
      v-for="date in days"
      :key="date"
      :date="date"
      :today="props.today"
      :selected="date === props.selected"
      :sum="sums.get(date)"
      :marked="marked.has(date)"
      @pick="emit('pick', date)"
    />
  </div>
</template>
