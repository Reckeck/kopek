<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { formatDayMonth, formatMoney, formatWeekday } from '@/shared/lib/format'
import { useIsPhone } from '@/shared/lib/phone'
import { dayKey } from '@/shared/lib/period'
import { cn } from '@/shared/lib/utils'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip'

import MonthCalendarCell from './MonthCalendarCell.vue'
import MonthCalendarHead from './MonthCalendarHead.vue'
import { monthWeeks, moveDay, shortSum, totalOf } from './month-calendar.lib'
import type { CalendarCell, CalendarSpan, MonthCalendarProps } from './month-calendar.types'
import { useCalendarPointer } from './use-calendar-pointer'

/**
 * The one month calendar of the app (owner, 27.11): ‹ month › with the month picker, Monday-first weeks with the
 * neighbour months' days faded, a cell per day (`CalendarCell`: the figure, the heat, the marks), a column of week
 * totals and the month's total (`#total` draws it in full), a preview of the day on hover (`#preview`), a click picks the day (`pick`), a mouse
 * drag across days picks a span (`v-model:span`), the arrows / Home / End / PageUp / PageDown move the focus. On a phone
 * it is compact: dots instead of figures. While `loading` the cells stay, empty, so nothing moves when data arrives.
 */
const props = withDefaults(defineProps<MonthCalendarProps>(), {
  cells: () => ({}),
  selected: null,
  today: undefined,
  min: undefined,
  max: undefined,
  totalLabel: undefined,
  format: undefined,
  weekCurrency: undefined,
  compact: undefined,
})
const month = defineModel<string>('month', { required: true })
const span = defineModel<CalendarSpan | null>('span', { default: null })
const emit = defineEmits<{ pick: [date: string] }>()
defineSlots<{
  toolbar?: () => unknown
  preview?: (scope: { date: string; cell: CalendarCell | undefined }) => unknown
  footer?: () => unknown
  total?: (scope: { value: number | null }) => unknown
}>()
const { t } = useI18n()
const phone = useIsPhone()

const today = computed(() => props.today ?? dayKey())
const compact = computed(() => props.compact ?? phone.value)
const totals = computed(() => props.weekTotals && !compact.value)
const weeks = computed(() => monthWeeks(month.value))
const weekdays = computed(() => Array.from({ length: 7 }, (_unused, index) => formatWeekday(new Date(2024, 0, 1 + index), 'short')))
const format = (value: number) => (props.format ? props.format(value) : shortSum(value, (text) => t('calendar.thousands', { value: text })))
const textOf = (date: string) => {
  const value = props.cells[date]?.value
  return value == null ? '' : format(value)
}
const weekTotal = (week: string[]) => {
  const value = totalOf(week, month.value, props.cells, props.totalPlanned)
  if (value === null) return ''
  if (props.weekCurrency && !props.format) return formatMoney(value, { currency: props.weekCurrency, compact: true, decimals: 1, signed: true })
  return format(value)
}
const monthSum = computed(() => totalOf(weeks.value.flat(), month.value, props.cells, props.totalPlanned))

const pointer = useCalendarPointer({
  enabled: () => props.spans && !compact.value,
  pick,
  done: (value) => {
    span.value = value
  },
})
const shownSpan = computed(() => pointer.draft.value ?? span.value)
const inSpan = (date: string) => Boolean(shownSpan.value && date >= shownSpan.value.from && date <= shownSpan.value.to)
const inRange = (key: string) => !(props.min && key < props.min) && !(props.max && key > props.max)

function pick(date: string) {
  if (!date.startsWith(month.value) && inRange(date.slice(0, 7))) month.value = date.slice(0, 7)
  focused.value = date
  emit('pick', date)
}

/** The roving focus: one day is in the tab order, the arrows move it (and the month with it). */
const grid = ref<HTMLElement | null>(null)
const focused = ref(props.selected ?? (today.value.startsWith(month.value) ? today.value : `${month.value}-01`))
watch(month, (value) => {
  if (!focused.value.startsWith(value)) focused.value = `${value}-01`
})
watch(
  () => props.selected,
  (value) => {
    if (value) focused.value = value
  },
)
function keydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && span.value) {
    span.value = null
    return
  }
  const next = moveDay(focused.value, event.key)
  if (!next || !inRange(next.slice(0, 7))) return
  event.preventDefault()
  if (!next.startsWith(month.value)) month.value = next.slice(0, 7)
  focused.value = next
  void nextTick().then(() => grid.value?.querySelector<HTMLElement>(`[data-date="${next}"]`)?.focus())
}
const labelOf = (date: string) => [formatDayMonth(`${date}T12:00:00`), textOf(date)].filter(Boolean).join(', ')
const columns = computed(() => (totals.value ? 'grid-cols-[repeat(7,minmax(0,1fr))_minmax(0,0.9fr)]' : 'grid-cols-7'))
</script>

<template>
  <div class="grid min-w-0 gap-3" data-month-calendar :data-compact="compact || undefined">
    <MonthCalendarHead v-model="month" :title="props.label" :min="props.min" :max="props.max"><slot name="toolbar" /></MonthCalendarHead>
    <fieldset
      ref="grid"
      :aria-label="props.label"
      :aria-busy="props.loading || undefined"
      :class="cn('m-0 grid min-w-0 border-0 p-0 select-none', columns, compact ? 'gap-1' : 'gap-1.5')"
      data-calendar-grid
      @keydown="keydown"
      @pointerdown="pointer.down"
      @pointermove="pointer.move"
      @pointerup="pointer.up"
      @pointercancel="pointer.up"
      @click="pointer.click"
    >
      <div v-for="(name, index) in weekdays" :key="name" class="flex h-5 items-center px-1.5 text-xs capitalize" :class="index >= 5 ? 'text-tertiary' : 'text-muted-foreground'">
        {{ name }}
      </div>
      <div v-if="totals" class="flex h-5 items-center justify-end px-1.5 text-xs text-muted-foreground">{{ t('monthCalendar.week') }}</div>
      <template v-for="week in weeks" :key="week[0]">
        <template v-for="date in week" :key="date">
          <Tooltip v-if="$slots.preview && !compact && date.startsWith(month)" :delay-duration="400">
            <TooltipTrigger as-child>
              <MonthCalendarCell
                :date="date"
                :cell="props.cells[date]"
                :text="textOf(date)"
                :label="labelOf(date)"
                :outside="false"
                :today="date === today"
                :selected="date === props.selected"
                :in-span="inSpan(date)"
                :focusable="date === focused"
                :compact="compact"
              />
            </TooltipTrigger>
            <TooltipContent side="top" class="max-w-64 px-3 py-2 text-sm" data-calendar-preview>
              <slot name="preview" :date="date" :cell="props.cells[date]" />
            </TooltipContent>
          </Tooltip>
          <MonthCalendarCell
            v-else
            :date="date"
            :cell="props.cells[date]"
            :text="textOf(date)"
            :label="labelOf(date)"
            :outside="!date.startsWith(month)"
            :today="date === today"
            :selected="date === props.selected"
            :in-span="inSpan(date)"
            :focusable="date === focused"
            :compact="compact"
          />
        </template>
        <div v-if="totals" class="flex min-w-0 items-end justify-end truncate px-1.5 pb-1.5 text-xs font-medium text-muted-foreground tabular-nums" data-calendar-week-total>
          {{ weekTotal(week) }}
        </div>
      </template>
    </fieldset>
    <div v-if="props.totalLabel || $slots.footer" class="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs text-muted-foreground">
      <slot name="footer" />
      <span v-if="props.totalLabel" class="ml-auto flex items-center gap-1.5" data-calendar-month-total>
        {{ props.totalLabel }}
        <span class="text-sm font-medium text-foreground tabular-nums">
          <slot name="total" :value="monthSum">{{ monthSum === null ? '—' : format(monthSum) }}</slot>
        </span>
      </span>
    </div>
  </div>
</template>
