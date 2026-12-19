<script setup lang="ts">
import { provide } from 'vue'
import { RadioGroupRoot } from 'reka-ui'

import { cn } from '@/shared/lib/utils'

import { CHOICE_GROUP_KEY } from './choice-card.constants'
import type { ChoiceCardsProps } from './choice-card.types'

/**
 * A group of `ChoiceCard`s where one is chosen: side by side, one under another when the width is short
 * (each track is at least 12rem, so two cards stack on a phone and sit in a row from a tablet).
 */
const props = withDefaults(defineProps<ChoiceCardsProps>(), { label: undefined, stacked: false, disabled: false })
const model = defineModel<string | null>({ default: null })

provide(CHOICE_GROUP_KEY, true)
</script>

<template>
  <RadioGroupRoot
    v-model="model"
    data-slot="choice-cards"
    :aria-label="props.label"
    :disabled="props.disabled"
    orientation="horizontal"
    :class="cn('grid gap-3', props.stacked ? 'grid-cols-1' : 'grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))]', props.class)"
  >
    <slot />
  </RadioGroupRoot>
</template>
