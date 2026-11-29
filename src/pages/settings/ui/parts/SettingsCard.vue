<script setup lang="ts">
import { Card } from '@/shared/ui/card'

/**
 * A card of «Настройки» (boards 394733, 396344): an optional title with an action on its right («Добавить ›»,
 * «Сделать сейчас ›»), then its rows inside a 16 px inset with hairlines between them and none under the last (owner, 27.11).
 */
defineProps<{ title?: string }>()
defineSlots<{ default(): unknown; action?(): unknown; top?(): unknown }>()
</script>

<template>
  <Card flush class="overflow-hidden">
    <div v-if="title || $slots.action" class="flex items-center justify-between gap-3 px-4 pt-4 pb-1">
      <h3 class="truncate text-base font-medium">{{ title }}</h3>
      <slot name="action" />
    </div>
    <slot name="top" />
    <div
      class="flex flex-col divide-y divide-border px-4 pb-1"
      :class="!title && !$slots.action && 'pt-1'"
    >
      <slot />
    </div>
  </Card>
</template>
