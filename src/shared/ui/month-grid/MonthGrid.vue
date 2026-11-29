<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'

import { formatMonthKey } from '@/shared/lib/format'
import { type MonthRange, currentMonth, monthKey } from '@/shared/lib/period'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'

import { MONTH_GRID_BOUNDS, monthTone, spanOfMonths } from './month-grid.lib'

/**
 * The one month grid of the app (owner, 27.11): ‹ year ›, then the year's twelve months in four columns. Single
 * (`v-model`, a month): a click picks it (`pick`). Range (`v-model:range`): a click picks one month, Shift + click (a
 * second tap on a touch screen) stretches the range to another, a mouse drag across months picks the months it
 * crosses. The running month is outlined, months outside `min`…`max` are off.
 */
const props = withDefaults(defineProps<{ min?: string; max?: string; touch?: boolean }>(), {
  min: MONTH_GRID_BOUNDS.min,
  max: MONTH_GRID_BOUNDS.max,
})
const month = defineModel<string>({ default: '' })
const range = defineModel<MonthRange | undefined>('range', { default: undefined })
const emit = defineEmits<{ pick: [key: string] }>()
const { t } = useI18n()

const isRange = computed(() => range.value !== undefined)
const focusKey = computed(() => (range.value ? range.value.to : month.value) || currentMonth())
const year = ref(Number(focusKey.value.slice(0, 4)))
watch(focusKey, (key) => {
  year.value = Number(key.slice(0, 4))
})
const months = computed(() => Array.from({ length: 12 }, (_unused, index) => monthKey(year.value, index)))
const now = currentMonth()
const off = (key: string) => key < props.min.slice(0, 7) || key > props.max.slice(0, 7)
const canPrev = computed(() => `${year.value - 1}-12` >= props.min.slice(0, 7))
const canNext = computed(() => `${year.value + 1}-01` <= props.max.slice(0, 7))
const picked = computed<MonthRange>(() => range.value ?? { from: month.value, to: month.value })

/** The range's first end on a touch screen: the next tap stretches the range from it. */
const anchor = ref<string | null>(null)
let dragFrom: string | null = null
let dragged = false

function click(key: string, event: MouseEvent) {
  if (dragged) {
    dragged = false
    return
  }
  if (!range.value) {
    month.value = key
    emit('pick', key)
    return
  }
  const extend = event.shiftKey || (props.touch && anchor.value !== null)
  const from = extend ? (anchor.value ?? range.value.from) : key
  range.value = spanOfMonths(from, key)
  anchor.value = extend ? null : key
}
function down(key: string, event: PointerEvent) {
  dragged = false
  dragFrom = isRange.value && event.pointerType !== 'touch' && event.button === 0 ? key : null
}
function move(event: PointerEvent) {
  if (!dragFrom || !(event.buttons & 1)) return
  const key = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-month]')?.dataset.month
  if (!key || off(key) || (key === dragFrom && !dragged)) return
  dragged = true
  range.value = spanOfMonths(dragFrom, key)
  anchor.value = null
}
const name = (key: string) => formatMonthKey(key, { month: 'short' }).replace('.', '')
</script>

<template>
  <div class="grid w-full gap-2" data-month-grid :data-mode="isRange ? 'range' : 'single'">
    <div class="flex items-center justify-between">
      <Button variant="ghost" size="icon-sm" :aria-label="t('ui.prevYear')" :disabled="!canPrev" data-month-grid-prev @click="year -= 1">
        <ChevronLeft class="size-4" />
      </Button>
      <span class="text-sm font-semibold tabular-nums" data-month-grid-year>{{ year }}</span>
      <Button variant="ghost" size="icon-sm" :aria-label="t('ui.nextYear')" :disabled="!canNext" data-month-grid-next @click="year += 1">
        <ChevronRight class="size-4" />
      </Button>
    </div>
    <div class="grid grid-cols-4 gap-1 select-none" @pointermove="move" @pointerup="dragFrom = null">
      <Button
        v-for="key in months"
        :key="key"
        variant="ghost"
        :class="cn('w-full px-0 font-normal capitalize', props.touch ? 'h-10' : 'h-9', monthTone(key, picked, now))"
        :disabled="off(key)"
        :aria-pressed="key >= picked.from && key <= picked.to"
        :aria-current="key === now ? 'date' : undefined"
        :data-month="key"
        @pointerdown="down(key, $event)"
        @click="click(key, $event)"
      >
        {{ name(key) }}
      </Button>
    </div>
  </div>
</template>
