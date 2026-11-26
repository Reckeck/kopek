<script setup lang="ts">
import { computed } from 'vue'

import { SIGN_TONE_CLASS, type SignTone, signTone } from '@/shared/lib/format'
import { cn } from '@/shared/lib/utils'

import type { DeltaProps } from './delta.types'

/** A change against a base: the sign as text (never colour alone), the colour by direction. */
const props = withDefaults(defineProps<DeltaProps>(), { text: undefined, inverse: false, chip: false, calm: 0 })

const direction = computed(() => signTone(props.value))
const SIGN_MARK: Record<SignTone, string> = { positive: '+', negative: '−', neutral: '' }
const tone = computed<SignTone>(() => {
  if (Math.abs(Number(props.value)) < props.calm) return 'neutral'
  if (!props.inverse || direction.value === 'neutral') return direction.value
  return direction.value === 'positive' ? 'negative' : 'positive'
})
/** The pill's fill and ink per tone (Chart/Delta: Good, Bad, Neutral). */
const CHIP_CLASS: Record<SignTone, string> = {
  positive: 'bg-success-soft text-success',
  negative: 'bg-destructive-soft text-destructive',
  neutral: 'bg-muted text-muted-foreground',
}
const body = computed(() => props.text ?? String(Math.abs(Number(props.value))))
</script>

<template>
  <span
    :class="
      cn(
        'tabular-nums',
        props.chip ? ['inline-flex h-4.5 shrink-0 items-center rounded-full px-1.5 text-2xs font-medium', CHIP_CLASS[tone]] : SIGN_TONE_CLASS[tone],
      )
    "
  >{{ SIGN_MARK[direction] }}{{ body }}</span>
</template>
