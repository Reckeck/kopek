<script setup lang="ts">
import { computed } from 'vue'

/**
 * The picked span on a time chart's SVG: a soft band from `x1` to `x2` between `top` and `bottom`, an edge line at each
 * side and the dates of the edges at its top. A narrow band puts the dates outside its edges.
 */
const props = defineProps<{ x1: number; x2: number; top: number; bottom: number; width: number; from: string; to: string }>()

/** Room a date label needs inside the band, px (11 px text, «12 мар»). */
const LABEL = 44
const inside = computed(() => props.x2 - props.x1 >= LABEL * 2 + 8)
const left = computed(() =>
  inside.value ? { x: props.x1 + 4, anchor: 'start' } : { x: Math.max(LABEL, props.x1 - 4), anchor: 'end' },
)
const right = computed(() =>
  inside.value ? { x: props.x2 - 4, anchor: 'end' } : { x: Math.min(props.width - LABEL, props.x2 + 4), anchor: 'start' },
)
</script>

<template>
  <g class="pointer-events-none" data-chart-span-band>
    <rect :x="props.x1" :y="props.top" :width="Math.max(1, props.x2 - props.x1)" :height="props.bottom - props.top" class="fill-foreground/6" />
    <line :x1="props.x1" :x2="props.x1" :y1="props.top" :y2="props.bottom" class="stroke-strong" stroke-width="1" />
    <line :x1="props.x2" :x2="props.x2" :y1="props.top" :y2="props.bottom" class="stroke-strong" stroke-width="1" />
    <text :x="left.x" :y="props.top + 11" :text-anchor="left.anchor" class="fill-muted-foreground text-2xs font-medium">{{ props.from }}</text>
    <text v-if="props.to !== props.from" :x="right.x" :y="props.top + 11" :text-anchor="right.anchor" class="fill-muted-foreground text-2xs font-medium">
      {{ props.to }}
    </text>
  </g>
</template>
