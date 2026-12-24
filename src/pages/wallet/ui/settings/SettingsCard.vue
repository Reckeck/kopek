<script setup lang="ts">
import { Card } from '@/shared/ui/card'

/** A card of the account settings (board 1025421): the title (with an optional action on its right), then its rows inside a 16 px inset. */
defineProps<{ title: string }>()
defineSlots<{ default?(): unknown; action?(): unknown }>()
</script>

<template>
  <Card flush class="overflow-hidden">
    <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 pt-4 pb-1">
      <h3 class="min-w-0 truncate text-base font-medium">{{ title }}</h3>
      <slot name="action" />
    </div>
    <div class="flex flex-col divide-y divide-border px-4 pb-1">
      <slot />
    </div>
  </Card>
</template>
