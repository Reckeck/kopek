<script setup lang="ts">
import { computed, inject, useId } from 'vue'
import { RadioGroupItem } from 'reka-ui'

import { cn } from '@/shared/lib/utils'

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
})
const emit = defineEmits<{ click: [] }>()

const inGroup = inject(CHOICE_GROUP_KEY, null) !== null
const hintId = useId()
const text = computed(() => (props.disabled && props.disabledReason ? props.disabledReason : props.description))
const classes = computed(() =>
  cn(
    'flex min-h-24 min-w-0 flex-col items-center gap-2 rounded-lg border border-strong bg-card p-4 text-center transition-colors outline-none',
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
    <slot name="icon"><component :is="icon" v-if="icon" class="size-8 text-primary" aria-hidden="true" /></slot>
    <span class="text-base font-medium">{{ title }}</span>
    <span v-if="text" :id="hintId" class="text-sm text-muted-foreground">{{ text }}</span>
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
    <slot name="icon"><component :is="icon" v-if="icon" class="size-8 text-primary" aria-hidden="true" /></slot>
    <span class="text-base font-medium">{{ title }}</span>
    <span v-if="text" :id="hintId" class="text-sm text-muted-foreground">{{ text }}</span>
  </button>
</template>
