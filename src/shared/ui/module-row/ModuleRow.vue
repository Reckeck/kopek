<script setup lang="ts">
import { IconBadge } from '@/shared/ui/icon-badge'
import { Label } from '@/shared/ui/label'
import { Switch } from '@/shared/ui/switch'

import type { ModuleRowProps } from './module-row.types'

/**
 * A module of the app (spec app-levels): its glyph, name, a line about what it holds, an optional mark beside the
 * name (`badge`) and a note under the line (`note`), and the switch at the end. Knows nothing of what a switch does.
 */
const props = withDefaults(defineProps<ModuleRowProps>(), { disabled: false })
const model = defineModel<boolean>({ required: true })
defineSlots<{ badge?(): unknown; note?(): unknown }>()
</script>

<template>
  <div class="flex items-start gap-3 py-3" data-module-row>
    <IconBadge :icon="props.icon" size="md" />
    <div class="grid min-w-0 flex-1 gap-0.5">
      <span class="flex flex-wrap items-center gap-2">
        <Label :for="props.id" class="text-base font-medium">{{ props.title }}</Label>
        <slot name="badge" />
      </span>
      <p class="text-sm text-muted-foreground">{{ props.description }}</p>
      <slot name="note" />
    </div>
    <Switch :id="props.id" v-model="model" :disabled="props.disabled" class="mt-1.5" />
  </div>
</template>
