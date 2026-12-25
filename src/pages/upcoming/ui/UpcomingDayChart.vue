<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatDayMonth, formatDayMonthShort, formatMoney } from '@/shared/lib/format'

import { Interactive } from '@/shared/ui/interactive'

import type { DayBar } from '../lib/upcoming-days'

/**
 * The next days as thin bars: income up, spend down, one scale for both, today at the left. A day with money is a button
 * (tap or click scrolls the feed to it, hover or focus reads its non-zero sides «+X · −Y» in the fixed line below); an empty day is a slot.
 * Bars are plain boxes in the chart tokens, so the chart is as tall before the data as after (`h-16`).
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
const ticks = computed(() => [0, 7, 14, 21, props.bars.length - 1].map((index) => props.bars[index]).filter(Boolean))
const label = (bar: DayBar) =>
  [
    formatDayMonth(bar.date),
    ...(bar.income > 0 ? [`+${formatMoney(bar.income, { currency: props.currency, decimals: 0 })}`] : []),
    ...(bar.spend > 0 ? [`−${formatMoney(bar.spend, { currency: props.currency, decimals: 0 })}`] : []),
  ].join(' · ')
</script>

<template>
  <div class="grid gap-1" data-upcoming-chart>
    <div class="relative flex h-16 gap-0.5">
      <span class="pointer-events-none absolute inset-x-0 h-px bg-border" :style="axis" aria-hidden="true" />
      <template v-for="bar in props.bars" :key="bar.date">
        <Interactive
          v-if="busy(bar)"
          as="button"
          kind="text"
          type="button"
          class="grid min-w-0 flex-1 cursor-pointer"
          :style="rows"
          :aria-label="label(bar)"
          :data-upcoming-bar="bar.date"
          @pointerenter="active = bar"
          @focus="active = bar"
          @click="active = bar; emit('pick', bar.date)"
        >
          <span class="flex w-full items-end pb-px"><span class="w-full rounded-t-sm bg-chart-income" :style="{ height: share(bar.income, peakIncome) }" /></span>
          <span class="flex w-full items-start pt-px"><span class="w-full rounded-b-sm bg-chart-over" :style="{ height: share(bar.spend, peakSpend) }" /></span>
        </Interactive>
        <span v-else class="min-w-0 flex-1" aria-hidden="true" />
      </template>
    </div>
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
