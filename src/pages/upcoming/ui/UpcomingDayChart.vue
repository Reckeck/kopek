<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatDayMonth, formatDayMonthShort } from '@/shared/lib/format'

import { Interactive } from '@/shared/ui/interactive'

import type { DayBar } from '../lib/upcoming-days'

/**
 * The next days as thin bars: income up, spend down, one scale for both, today at the left. The whole strip is one
 * control (a day bar is too thin to aim at with a finger): a pointer picks the nearest day with money and reads its
 * non-zero sides «+X · −Y» in the fixed line below, a tap or click scrolls the feed to it; the arrow keys walk the days
 * with money and Enter jumps. Bars are plain boxes in the chart tokens, so the chart is as tall before the data as after.
 */
const props = defineProps<{ bars: DayBar[]; currency: string }>()
const emit = defineEmits<{ pick: [date: string] }>()
const { t } = useI18n()

const active = ref<DayBar | null>(null)
const peakIncome = computed(() => Math.max(...props.bars.map((bar) => bar.income), 0))
const peakSpend = computed(() => Math.max(...props.bars.map((bar) => bar.spend), 0))
const MIN_SIDE = 0.15
const upShare = computed(() => {
  const total = peakIncome.value + peakSpend.value
  return total > 0 ? Math.min(Math.max(peakIncome.value / total, MIN_SIDE), 1 - MIN_SIDE) : 0.5
})
const rows = computed(() => ({ gridTemplateRows: `${upShare.value * 100}% ${(1 - upShare.value) * 100}%` }))
const axis = computed(() => ({ top: `${upShare.value * 100}%` }))
const share = (value: number, peak: number) =>
  value > 0 ? `max(${Math.round((value / peak) * 1000) / 10}%, 3px)` : '0'
const busy = (bar: DayBar) => bar.income > 0 || bar.spend > 0
const busyIndexes = computed(() => props.bars.flatMap((bar, index) => (busy(bar) ? [index] : [])))

function nearest(event: PointerEvent | MouseEvent): DayBar | null {
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect()
  if (!busyIndexes.value.length || box.width <= 0) return null
  const slot = ((event.clientX - box.left) / box.width) * props.bars.length - 0.5
  const index = busyIndexes.value.reduce((best, current) =>
    Math.abs(current - slot) < Math.abs(best - slot) ? current : best,
  )
  return props.bars[index] ?? null
}
function point(event: PointerEvent) {
  active.value = nearest(event)
}
function pick(event: MouseEvent) {
  const bar = event.detail > 0 ? nearest(event) : active.value
  if (!bar) return
  active.value = bar
  emit('pick', bar.date)
}
function step(direction: 1 | -1) {
  const list = busyIndexes.value
  if (!list.length) return
  const current = active.value ? props.bars.indexOf(active.value) : -1
  const position = list.indexOf(current)
  const next = position < 0 ? (direction > 0 ? 0 : list.length - 1) : Math.min(Math.max(position + direction, 0), list.length - 1)
  active.value = props.bars[list[next] as number] ?? null
}
const ticks = computed(() => [0, 7, 14, 21, props.bars.length - 1].map((index) => props.bars[index]).filter(Boolean))
</script>

<template>
  <div class="grid gap-1" data-upcoming-chart>
    <Interactive
      as="button"
      kind="text"
      type="button"
      class="relative flex h-16 w-full cursor-pointer gap-0.5"
      :aria-label="t('upcoming.chartHint')"
      data-upcoming-strip
      @pointermove="point"
      @pointerdown="point"
      @click="pick"
      @focus="active ?? step(1)"
      @keydown.right.prevent="step(1)"
      @keydown.left.prevent="step(-1)"
    >
      <span class="pointer-events-none absolute inset-x-0 h-px bg-border" :style="axis" aria-hidden="true" />
      <span
        v-for="bar in props.bars"
        :key="bar.date"
        class="pointer-events-none grid min-w-0 flex-1"
        :class="{ 'opacity-60': active && active !== bar && busy(bar) }"
        :style="rows"
        :data-upcoming-bar="busy(bar) ? bar.date : undefined"
        aria-hidden="true"
      >
        <span class="flex w-full items-end pb-px"><span class="w-full rounded-t-sm bg-chart-income" :style="{ height: share(bar.income, peakIncome) }" /></span>
        <span class="flex w-full items-start pt-px"><span class="w-full rounded-b-sm bg-chart-over" :style="{ height: share(bar.spend, peakSpend) }" /></span>
      </span>
    </Interactive>
    <div class="flex justify-between text-xs text-muted-foreground" aria-hidden="true">
      <span v-for="bar in ticks" :key="bar.date">{{ formatDayMonthShort(bar.date) }}</span>
    </div>
    <p class="flex h-5 items-center gap-2 text-xs text-muted-foreground" data-upcoming-chart-readout aria-live="polite">
      <template v-if="active">
        <span>{{ formatDayMonth(active.date) }}</span>
        <template v-if="active.income > 0">
          <span>·</span>
          <Money :amount="active.income" :currency="props.currency" signed flow="income" :decimals="0" />
        </template>
        <template v-if="active.spend > 0">
          <span>·</span>
          <Money :amount="active.spend" :currency="props.currency" signed flow="expense" :decimals="0" />
        </template>
      </template>
      <span v-else>{{ t('upcoming.chartHint') }}</span>
    </p>
  </div>
</template>
