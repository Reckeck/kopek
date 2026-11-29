<script setup lang="ts">
import { computed } from 'vue'

import { tintStyle } from '@/shared/lib/store-tint'
import { cn } from '@/shared/lib/utils'

import { ICON_BADGE_SIZE_CLASS, ICON_BADGE_STROKE_WIDTH, ICON_BADGE_TONE_CLASS } from './icon-badge.constants'
import type { IconBadgeProps } from './icon-badge.types'

/** The circled glyph at the start of a row: sunken background, soft positive for income, an account's own colour. */
const props = withDefaults(defineProps<IconBadgeProps>(), { size: 'md', tone: 'neutral', color: undefined })
const tint = computed(() => tintStyle(props.color))
</script>

<template>
  <span
    :class="cn('inline-flex shrink-0 items-center justify-center rounded-full', ICON_BADGE_SIZE_CLASS[props.size].circle, tint ? 'store-badge' : ICON_BADGE_TONE_CLASS[props.tone])"
    :style="tint"
    :data-store-color="tint ? tint['--store-color'] : undefined"
    aria-hidden="true"
  >
    <component :is="props.icon" :class="ICON_BADGE_SIZE_CLASS[props.size].glyph" :stroke-width="ICON_BADGE_STROKE_WIDTH" />
  </span>
</template>
