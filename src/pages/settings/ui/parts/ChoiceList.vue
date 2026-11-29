<script setup lang="ts">
import { Label } from '@/shared/ui/label'
import { RadioGroup, RadioGroupItem } from '@/shared/ui/radio-group'

import type { Choice } from './choice'

/**
 * A choice of one (boards 395222 «Автоблокировка», 396941 «Основная валюта», 394902 «Уровень защиты»): each a row
 * with its name, what it means under it and the radio on the right, hairlines between them.
 */
const props = defineProps<{ choices: Choice[]; name: string; titleClass?: string }>()
const model = defineModel<string>({ required: true })
</script>

<template>
  <RadioGroup v-model="model" class="gap-0">
    <Label
      v-for="choice in props.choices"
      :key="choice.value"
      :for="`${props.name}-${choice.value}`"
      :class="choice.disabled ? 'cursor-default' : 'cursor-pointer'"
      class="flex min-h-13 items-center justify-between gap-3 border-b border-border py-2.5 font-normal last:border-b-0"
    >
      <span class="grid min-w-0 gap-0.5">
        <span class="font-medium" :class="props.titleClass ?? 'text-base'">{{ choice.label }}</span>
        <span v-if="choice.hint" class="text-sm text-muted-foreground">{{ choice.hint }}</span>
      </span>
      <RadioGroupItem
        :id="`${props.name}-${choice.value}`"
        :value="choice.value"
        :disabled="choice.disabled"
        class="size-6 disabled:opacity-100"
      />
    </Label>
  </RadioGroup>
</template>
