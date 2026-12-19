<script setup lang="ts">
import { computed, inject, useId } from 'vue'
import { RadioGroupItem } from 'reka-ui'

import { cn } from '@/shared/lib/utils'

import ChoiceCardBody from './ChoiceCardBody.vue'
import { CHOICE_GROUP_KEY } from './choice-card.constants'
import type { ChoiceCardProps } from './choice-card.types'

/**
 * A big card that offers one way among a few: an icon or an illustration on top, a title, a line about
 * what happens. Inside `ChoiceCards` it is a radio item (arrows move, Space picks); alone it is a button.
 * Knows nothing of what is chosen — the screen decides.
 */
const props = withDefaults(defineProps<ChoiceCardProps>(), {
  description: undefined,
  icon: undefined,
  value: undefined,
  selected: false,
  disabled: false,
  disabledReason: undefined,
  variant: 'tile',
})
const emit = defineEmits<{ click: [] }>()

const inGroup = inject(CHOICE_GROUP_KEY, null) !== null
const hintId = useId()
const text = computed(() => (props.disabled && props.disabledReason ? props.disabledReason : props.description))
const option = computed(() => props.variant === 'option')
const classes = computed(() =>
  cn(
    'group flex min-w-0 flex-col rounded-lg border border-strong bg-card p-4 transition-colors outline-none',
    option.value ? 'items-stretch gap-1 text-left' : 'min-h-24 items-center gap-2 text-center',
    'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background',
    'enabled:hover:bg-muted data-[state=checked]:border-primary data-[state=checked]:bg-selected aria-pressed:border-primary aria-pressed:bg-selected',
    'disabled:cursor-not-allowed disabled:opacity-60',
    props.class,
  ),
)
</script>

<template>
  <RadioGroupItem
    v-if="inGroup"
    data-slot="choice-card"
    :value="value ?? title"
    :disabled="disabled"
    :aria-describedby="text ? hintId : undefined"
    :class="classes"
  >
    <ChoiceCardBody :icon="icon" :title="title" :text="text" :hint-id="hintId" :option="option">
      <template v-if="$slots.icon" #icon><slot name="icon" /></template>
      <template v-if="$slots.title" #title><slot name="title" /></template>
    </ChoiceCardBody>
  </RadioGroupItem>
  <button
    v-else
    type="button"
    data-slot="choice-card"
    :disabled="disabled"
    :aria-pressed="selected"
    :aria-describedby="text ? hintId : undefined"
    :class="classes"
    @click="emit('click')"
  >
    <ChoiceCardBody :icon="icon" :title="title" :text="text" :hint-id="hintId" :option="option">
      <template v-if="$slots.icon" #icon><slot name="icon" /></template>
      <template v-if="$slots.title" #title><slot name="title" /></template>
    </ChoiceCardBody>
  </button>
</template>
