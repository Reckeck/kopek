<script setup lang="ts">
import { computed } from 'vue'

import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'

import { isWeekend } from './month-calendar.lib'
import type { CalendarCell } from './month-calendar.types'

/**
 * One day of the month calendar: the date top-left, the marks top-right (money in, something planned, over the
 * allowance), the figure at the bottom; the fill is the day's heat. Today is outlined inside, the chosen day ringed
 * outside (a ring is a shadow: marking a day moves nothing, rule 17); a day of a neighbour month is faded; a day in the
 * dragged span is tinted. `compact` (a phone): the date in the middle, the marks under it, no figure.
 */
const props = defineProps<{
  date: string
  cell?: CalendarCell
  text: string
  label: string
  outside: boolean
  today: boolean
  selected: boolean
  inSpan: boolean
  focusable: boolean
  compact: boolean
}>()

const HEAT = ['', 'bg-chart-heat-1', 'bg-chart-heat-2', 'bg-chart-heat-3', 'bg-chart-heat-4']
const heat = computed(() => (props.outside ? 0 : (props.cell?.heat ?? 0)))
/** The two darkest fills take the page's background colour for the text. */
const dark = computed(() => heat.value >= 3)
const planned = computed(() => props.cell?.planned && !props.outside)
const shown = computed(() => !props.outside && props.text !== '')
const classes = computed(() =>
  cn(
    'relative min-w-0 rounded-md border border-transparent px-1.5 font-normal tabular-nums',
    props.compact ? 'h-11 flex-col items-center justify-center gap-0.5 py-1' : 'h-16 flex-col items-stretch justify-between py-1.5',
    // an empty day is a faint tile, so a figure always sits in a visible cell; a planned one is an outline
    heat.value > 0 ? HEAT[heat.value] : !props.outside && !planned.value && 'bg-muted/60',
    dark.value && 'text-background hover:text-background',
    heat.value > 0 && 'hover:brightness-95',
    planned.value && heat.value === 0 && 'border-dashed border-border',
    props.outside && 'opacity-40',
    props.inSpan && heat.value === 0 && 'bg-primary/10',
    props.inSpan && 'ring-2 ring-primary/40 ring-inset',
    props.today && !props.inSpan && 'ring-1 ring-foreground ring-inset',
    props.selected && 'shadow-[0_0_0_2px_var(--color-card),0_0_0_4px_var(--color-primary)]',
  ),
)
</script>

<template>
  <Button
    variant="ghost"
    size="block"
    :class="classes"
    :tabindex="props.focusable ? 0 : -1"
    :aria-pressed="props.selected"
    :aria-current="props.today ? 'date' : undefined"
    :aria-label="props.label"
    :data-date="props.date"
    data-calendar-cell
  >
    <span class="flex w-full items-start justify-between gap-1" :class="props.compact && 'justify-center'">
      <span
        class="text-sm leading-4"
        :class="[
          (props.today || props.selected) && 'font-semibold',
          isWeekend(props.date) && !dark && !props.today && 'text-muted-foreground',
        ]"
      >
        {{ Number(props.date.slice(8)) }}
      </span>
      <span v-if="!props.compact && !props.outside" class="flex gap-0.5 pt-0.5" aria-hidden="true">
        <span v-if="props.cell?.over" class="size-1.5 rounded-full bg-destructive" data-mark="over" />
        <span v-if="props.cell?.income" class="size-1.5 rounded-full bg-success" data-mark="income" />
        <span v-if="props.cell?.marked" class="size-1.5 rounded-full" :class="dark ? 'bg-background' : 'bg-muted-foreground'" data-mark="planned" />
      </span>
    </span>
    <!-- compact: the marks go where the figure would; the row is always there, so cells keep one height -->
    <span v-if="props.compact" class="flex h-1.5 items-center gap-0.5" aria-hidden="true">
      <template v-if="!props.outside">
        <span v-if="props.cell?.over" class="size-1.5 rounded-full bg-destructive" />
        <span v-if="props.cell?.income" class="size-1.5 rounded-full bg-success" />
        <span v-if="props.cell?.marked" class="size-1.5 rounded-full" :class="dark ? 'bg-background' : 'bg-muted-foreground'" />
      </template>
    </span>
    <span
      v-else
      class="truncate text-right text-xs leading-4"
      :class="[!shown && 'invisible', planned ? 'text-muted-foreground' : 'font-medium', props.cell?.over && !dark && 'text-destructive']"
    >
      {{ shown ? props.text : '·' }}
    </span>
  </Button>
</template>
