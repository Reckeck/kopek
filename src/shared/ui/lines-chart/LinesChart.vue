<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useElementSize } from '@vueuse/core'

import { numberFormat } from '@/shared/lib/format'
import { unitPriceDecimals } from '@/shared/lib/unit-price'

import { LINE_FILL_CLASS, LINE_STROKE_CLASS } from './lines-chart.constants'
import { LINES, linesGeometry, positionAt } from './lines-chart.geometry'
import type { LinesChartProps } from './lines-chart.types'

/**
 * Several lines over one x axis (this month against the last by day; nominal against real net worth by month), a
 * dashed one for a reference, a readout of the position under the pointer or finger and, at rest, of `restIndex`.
 */
const props = withDefaults(defineProps<LinesChartProps>(), { restIndex: null })
const box = useTemplateRef<HTMLElement>('box')
const { width } = useElementSize(box)
const geometry = computed(() => linesGeometry(props.series, Math.round(width.value) || 320))
/** One decimal is enough for an axis, unless the whole of it is under 1 (a price per gram): then what its step needs. */
const compact = computed(() => {
  const highest = Math.max(...geometry.value.ticks.map((tick) => Math.abs(tick.value)))
  const step = (geometry.value.ticks[1]?.value ?? 1) - (geometry.value.ticks[0]?.value ?? 0)
  return numberFormat({ notation: 'compact', maximumFractionDigits: highest <= 1 ? unitPriceDecimals(step) : 1 })
})

const hovered = ref<number | null>(null)
function track(event: PointerEvent) {
  const rect = (event.currentTarget as SVGSVGElement).getBoundingClientRect()
  if (rect.width === 0) return
  hovered.value = positionAt(event.clientX - rect.left, geometry.value.count, rect.width)
}
const active = computed(() => hovered.value ?? props.restIndex)
const readoutLeft = computed(() => {
  if (active.value === null) return 0
  return Math.min(geometry.value.width - 80, Math.max(80, geometry.value.xOf(active.value)))
})
const readout = computed(() => {
  const index = active.value
  if (index === null) return null
  const rows = props.series.flatMap((line) => {
    const value = line.values[index]
    return value === null || value === undefined ? [] : [{ key: line.key, label: line.label, value: props.valueText(value) }]
  })
  return rows.length ? { heading: props.headingOf(index), rows } : null
})
</script>

<template>
  <div ref="box" class="relative w-full" :style="{ height: `${LINES.height + 44}px` }" data-lines-chart>
    <div
      v-if="readout"
      class="pointer-events-none absolute top-0 -translate-x-1/2 rounded-lg bg-foreground px-2.5 py-1.5 text-2xs font-medium whitespace-nowrap text-background"
      :style="{ left: `${readoutLeft}px` }"
      data-lines-readout
    >
      <p class="opacity-70">{{ readout.heading }}</p>
      <p v-for="row in readout.rows" :key="row.key" class="tabular-nums">{{ row.label }}: {{ row.value }}</p>
    </div>
    <svg
      :width="geometry.width"
      :height="LINES.height"
      :viewBox="`0 0 ${geometry.width} ${LINES.height}`"
      class="absolute inset-x-0 bottom-0 block touch-pan-y"
      role="img"
      :aria-label="props.alt"
      @pointermove="track"
      @pointerdown="track"
      @pointerleave="hovered = null"
    >
      <title>{{ props.alt }}</title>
      <g v-for="tick in geometry.ticks" :key="tick.value">
        <line
          :x1="LINES.left"
          :x2="geometry.width - LINES.right"
          :y1="tick.y"
          :y2="tick.y"
          :class="tick.value === 0 ? 'stroke-strong' : 'stroke-chart-grid'"
          stroke-width="1"
        />
        <text :x="LINES.left - 6" :y="tick.y + 4" text-anchor="end" class="fill-tertiary text-2xs font-medium">
          {{ compact.format(tick.value) }}
        </text>
      </g>
      <line
        v-if="active !== null"
        :x1="geometry.xOf(active)"
        :x2="geometry.xOf(active)"
        :y1="LINES.top"
        :y2="LINES.height - LINES.bottom"
        class="stroke-strong"
        stroke-width="1"
      />
      <g v-for="(line, position) in geometry.lines" :key="line.key">
        <path
          :d="line.path"
          fill="none"
          :class="LINE_STROKE_CLASS[props.series[position].tone]"
          stroke-width="2"
          stroke-linejoin="round"
          :stroke-dasharray="props.series[position].dashed ? '4 4' : undefined"
        />
        <circle
          v-if="active !== null && line.points[active]"
          :cx="line.points[active]?.x"
          :cy="line.points[active]?.y"
          r="4"
          :class="LINE_FILL_CLASS[props.series[position].tone]"
        />
      </g>
      <text
        v-for="tick in props.ticks"
        :key="tick.index"
        :x="geometry.xOf(tick.index)"
        :y="LINES.height - 7"
        :text-anchor="tick.index === geometry.count - 1 && geometry.count > 1 ? 'end' : 'middle'"
        class="fill-tertiary text-2xs font-medium"
      >
        {{ tick.text }}
      </text>
    </svg>
  </div>
</template>
