<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'

import { shortSum } from '../spending-calendar.lib'

/**
 * One day of the month (board 375046): its number and, under it, what the day left in money,
 * short (`−1,2к`, `+30к`). The chosen day is filled with the ink colour.
 */
const props = defineProps<{ day: CalendarDay; today: string; selected: boolean }>()
const emit = defineEmits<{ pick: [] }>()
const { t } = useI18n()

const isToday = computed(() => props.day.date === props.today)
const net = computed(() => Number(props.day.income) - Number(props.day.spent))
const sum = computed(() => (net.value ? shortSum(net.value, (value) => t('calendar.thousands', { value })) : ''))
</script>

<template>
  <Button
    variant="ghost"
    size="block"
    :class="
      cn(
        'h-auto min-h-14 min-w-0 flex-col items-center justify-center gap-0 rounded-lg px-0.5 py-1.5 font-normal',
        props.selected && 'bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground',
        props.day.forecast && !props.selected && 'text-muted-foreground',
      )
    "
    :aria-pressed="props.selected"
    :aria-current="isToday ? 'date' : undefined"
    data-calendar-day
    @click="emit('pick')"
  >
    <span class="text-sm tabular-nums" :class="isToday && 'font-semibold'">{{ Number(props.day.date.slice(8)) }}</span>
    <span v-if="isToday" class="sr-only">{{ t('calendar.today') }}</span>
    <span class="h-4 max-w-full truncate text-2xs tabular-nums" :class="!props.selected && 'text-muted-foreground'">{{ sum }}</span>
  </Button>
</template>
