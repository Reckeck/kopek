<script setup lang="ts">
// check-ui-ignore raw-input: the range slider has no shared component
import { Input } from '@/shared/ui/input'

import { RADIUS_MAX_REM, radiusRem, remText } from '../model/draft'

/** The corner radius: a slider within 0 to 2 rem and a text field for an exact length. */
defineProps<{ token: string; problem?: string }>()
const value = defineModel<string>({ required: true })
</script>

<template>
  <div class="grid gap-1" :data-theme-editor-field="token">
    <span class="text-xs text-muted-foreground">{{ token }}</span>
    <div class="flex items-center gap-2">
      <input
        type="range"
        min="0"
        :max="RADIUS_MAX_REM"
        step="0.05"
        class="flex-1"
        :value="radiusRem(value)"
        :aria-label="token"
        data-theme-editor-slider
        @input="value = remText(Number(($event.target as HTMLInputElement).value))"
      />
      <Input v-model="value" class="w-28" :aria-label="token" :aria-invalid="problem !== undefined" data-theme-editor-text />
    </div>
    <p v-if="problem" class="text-xs text-destructive" data-theme-editor-invalid>{{ problem }}</p>
  </div>
</template>
