<script setup lang="ts">
// check-ui-ignore raw-input: the native colour picker has no shared component
import { Input } from '@/shared/ui/input'

import { swatchColor } from '../model/draft'

/** One colour token: the native picker plus a text field that takes any colour of the grammar; the problem is shown under it. */
defineProps<{ token: string; problem?: string }>()
const value = defineModel<string>({ required: true })
</script>

<template>
  <div class="grid gap-1" :data-theme-editor-field="token">
    <span class="text-xs text-muted-foreground">{{ token }}</span>
    <div class="flex items-center gap-2">
      <input
        type="color"
        class="h-10 w-12 shrink-0 cursor-pointer rounded-md border border-strong bg-card"
        :value="swatchColor(value)"
        :aria-label="token"
        data-theme-editor-color
        @input="value = ($event.target as HTMLInputElement).value"
      />
      <Input v-model="value" class="flex-1" :aria-label="token" :aria-invalid="problem !== undefined" data-theme-editor-text />
    </div>
    <p v-if="problem" class="text-xs text-destructive" data-theme-editor-invalid>{{ problem }}</p>
  </div>
</template>
