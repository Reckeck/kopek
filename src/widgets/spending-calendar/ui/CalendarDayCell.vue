<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'

import { shortSum } from '../spending-calendar.lib'

/**
 * One day of the month (board 375046): a 56 px cell, its number and, under it, what the day left in money,
 * short (`−1,2к`, `+30к`); a day ahead shows what is `planned` on it. A day with no sum keeps its number in the
 * middle. The chosen day is filled with the ink colour.
 */
const props = defineProps<{ day: CalendarDay; today: string; selected: boolean; planned?: number | null }>()
const emit = defineEmits<{ pick: [] }>()
const { t } = useI18n()

const isToday = computed(() => props.day.date === props.today)
const net = computed(() => (props.day.date > props.today ? (props.planned ?? 0) : Number(props.day.income) - Number(props.day.spent)))
const sum = computed(() => (net.value ? shortSum(net.value, (value) => t('calendar.thousands', { value })) : ''))
</script>

<template>
  <Button
    variant="ghost"
    size="block"
    :class="
      cn(
        'h-14 min-w-0 flex-col items-center justify-center gap-0 rounded-sm px-0.5 py-0 font-normal',
        props.selected && 'bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground',
      )
    "
    :aria-pressed="props.selected"
    :aria-current="isToday ? 'date' : undefined"
    data-calendar-day
    @click="emit('pick')"
  >
    <span class="text-sm leading-5 tabular-nums" :class="(props.selected || isToday) && 'font-medium'">{{ Number(props.day.date.slice(8)) }}</span>
    <span v-if="isToday" class="sr-only">{{ t('calendar.today') }}</span>
    <span v-if="sum" class="max-w-full truncate text-2xs font-medium tabular-nums" :class="!props.selected && 'text-muted-foreground'">{{ sum }}</span>
  </Button>
</template>
