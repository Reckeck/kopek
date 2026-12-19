<script setup lang="ts">
import { ChoiceCard, ChoiceCards } from '@/shared/ui/choice-card'

import type { Choice } from './choice'

const props = defineProps<{ choices: Choice[]; name: string; label?: string }>()
const model = defineModel<string>({ required: true })

function pick(value: string | null) {
  if (value !== null) model.value = value
}
</script>

<template>
  <ChoiceCards :model-value="model" stacked :label="props.label" @update:model-value="pick">
    <ChoiceCard
      v-for="choice in props.choices"
      :id="`${props.name}-${choice.value}`"
      :key="choice.value"
      :value="choice.value"
      variant="option"
      :title="choice.label"
      :description="choice.hint"
      :disabled="choice.disabled"
    />
  </ChoiceCards>
</template>
