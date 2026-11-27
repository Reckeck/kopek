<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { formatDayMonth } from '@/shared/lib/format'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { shortSum } from '@/widgets/spending-calendar'

/**
 * A day of the payments calendar (board 478478): its number and, under it, the signed sum planned on it, short
 * (`+30к`, `−900`); a dot when something is on the day without a sum. Today is outlined, the chosen day filled with ink.
 */
const props = defineProps<{ date: string; today: string; selected: boolean; sum?: number; marked?: boolean }>()
const emit = defineEmits<{ pick: [] }>()
const { t } = useI18n()

const isToday = computed(() => props.date === props.today)
const short = computed(() => (props.sum ? shortSum(props.sum, (value) => t('calendar.thousands', { value })) : ''))
</script>

<template>
  <Button
    variant="ghost"
    size="block"
    :class="
      cn(
        'h-14 min-w-0 flex-col items-center justify-center gap-0 rounded-md border border-transparent px-0.5 py-0 font-normal',
        isToday && 'border-strong',
        props.selected && 'border-primary bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground',
      )
    "
    :aria-pressed="props.selected"
    :aria-current="isToday ? 'date' : undefined"
    :aria-label="formatDayMonth(`${props.date}T12:00:00`)"
    data-payments-day
    @click="emit('pick')"
  >
    <span class="text-sm leading-5 tabular-nums" :class="(props.selected || isToday) && 'font-medium'">{{ Number(props.date.slice(8)) }}</span>
    <span v-if="short" class="max-w-full truncate text-2xs leading-3.5 tabular-nums" :class="!props.selected && 'text-muted-foreground'">{{ short }}</span>
    <span v-else-if="props.marked" class="mt-0.5 size-1 rounded-full" :class="props.selected ? 'bg-primary-foreground' : 'bg-foreground'" aria-hidden="true" />
  </Button>
</template>
