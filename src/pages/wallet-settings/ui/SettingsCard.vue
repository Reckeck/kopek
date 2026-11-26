<script setup lang="ts">
import { Card } from '@/shared/ui/card'

/** A card of the account settings (board 1025421): the title, then its rows inside a 16 px inset. */
defineProps<{ title: string }>()
</script>

<template>
  <Card flush class="overflow-hidden">
    <h3 class="truncate px-4 pt-4 pb-1 text-base font-medium">{{ title }}</h3>
    <div class="flex flex-col divide-y divide-border px-4 pb-1">
      <slot />
    </div>
  </Card>
</template>
