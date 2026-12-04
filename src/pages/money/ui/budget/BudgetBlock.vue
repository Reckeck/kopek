<script setup lang="ts">
import { Card } from '@/shared/ui/card'

/** One block of the Budget page: a card with its title, a muted hint beside it and a slot for the way on. */
defineProps<{ title: string; hint?: string; bodyClass?: string }>()
</script>

<template>
  <Card class="min-w-0 [&>[data-slot=card-content]]:h-full">
    <div :class="['grid h-full min-w-0 gap-3', bodyClass]">
    <div class="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <h2 class="text-base font-medium"><slot name="title">{{ title }}</slot></h2>
      <p v-if="hint" class="min-w-0 text-xs text-muted-foreground">{{ hint }}</p>
      <slot name="action" />
    </div>
    <slot />
    </div>
  </Card>
</template>
