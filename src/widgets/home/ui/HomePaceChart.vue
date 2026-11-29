<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { formatDayAbbr } from '@/shared/lib/date-range'

/**
 * The hero's pace chart (Pace chart 460504, 84 high): the plan as a dashed line from the month's budget to zero,
 * what is left so far (solid, washed under), the rest of the month dotted, a dot on today, the first and last day.
 */
const props = defineProps<{
  days: { date: string; left: number }[]
  today: string
  label: string
  /** The ring around today's dot: the card's own fill. */
  ring: string
  /** Red, in place of the last day: «деньги закончатся 24-го» (board 399395). */
  endNote?: string
}>()

const { locale } = useI18n()

const VIEW_W = 100
const VIEW_H = 60
/** A coordinate to two places, for a short `points` string. */
const coord = (value: number) => String(Math.round(value * 100) / 100)

const geometry = computed(() => {
  const values = props.days.map((day) => day.left)
  const top = Math.max(...values, 0) || 1
  const low = Math.min(...values, 0)
  const span = top - low || 1
  const step = VIEW_W / Math.max(values.length - 1, 1)
  const toY = (value: number) => VIEW_H - ((value - low) / span) * (VIEW_H - 4) - 2
  const points = values.map((value, index) => ({ x: index * step, y: toY(value) }))
  const todayIndex = Math.max(
    props.days.findIndex((day) => day.date === props.today),
    0,
  )
  const line = (from: number, to: number) =>
    points
      .slice(from, to + 1)
      .map((point) => `${coord(point.x)},${coord(point.y)}`)
      .join(' ')
  const past = line(0, todayIndex)
  return {
    past,
    future: line(todayIndex, points.length - 1),
    wash: `0,${VIEW_H} ${past} ${coord(points[todayIndex]?.x ?? 0)},${VIEW_H}`,
    plan: { y1: toY(values[0] ?? 0), y2: toY(0) },
    today: points[todayIndex] ?? { x: 0, y: 0 },
  }
})
const first = computed(() => props.days[0]?.date)
const last = computed(() => props.days.at(-1)?.date)
</script>

<template>
  <figure class="grid gap-1">
    <!-- The dot stays round: it sits over the stretched SVG, placed in percent of the same box. -->
    <div class="relative h-16">
      <svg class="block size-full overflow-visible" :viewBox="`0 0 ${VIEW_W} ${VIEW_H}`" preserveAspectRatio="none" role="img" :aria-label="label">
        <title>{{ label }}</title>
        <line x1="0" :y1="VIEW_H" :x2="VIEW_W" :y2="VIEW_H" class="stroke-strong" stroke-opacity="0.6" stroke-width="1" vector-effect="non-scaling-stroke" />
        <polygon :points="geometry.wash" class="fill-foreground/8" />
        <line
          x1="0"
          :y1="geometry.plan.y1"
          :x2="VIEW_W"
          :y2="geometry.plan.y2"
          class="stroke-strong"
          stroke-width="1.5"
          stroke-dasharray="4 4"
          vector-effect="non-scaling-stroke"
        />
        <polyline
          :points="geometry.future"
          fill="none"
          class="stroke-foreground"
          stroke-width="2"
          stroke-dasharray="2 4"
          vector-effect="non-scaling-stroke"
        />
        <polyline
          :points="geometry.past"
          fill="none"
          class="stroke-foreground"
          stroke-width="2.5"
          stroke-linejoin="round"
          vector-effect="non-scaling-stroke"
        />
      </svg>
      <span
        class="absolute -mt-1.25 -ml-1.25 size-2.5 rounded-full bg-foreground ring-2"
        :class="ring"
        :style="{ left: `${geometry.today.x}%`, top: `${(geometry.today.y / VIEW_H) * 100}%` }"
        aria-hidden="true"
      />
    </div>
    <figcaption class="flex justify-between text-2xs font-medium text-muted-foreground">
      <span>{{ first ? formatDayAbbr(first, locale) : '' }}</span>
      <span v-if="endNote" class="text-destructive">{{ endNote }}</span>
      <span v-else>{{ last ? formatDayAbbr(last, locale) : '' }}</span>
    </figcaption>
  </figure>
</template>
