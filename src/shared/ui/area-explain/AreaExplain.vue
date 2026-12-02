<script setup lang="ts">
import type { Component } from 'vue'

import { EmptyState } from '@/shared/ui/empty-state'

/**
 * The screen a hidden area's address leads to (the crypto module, the advanced level, «Бизнес», «Имущество»): what
 * the area is, that its data is kept, and the one button (default slot) that turns it on. Until the setting is known
 * (`known`) the card is not drawn, so the wrong offer never flashes; the note under it holds its place.
 */
withDefaults(defineProps<{ icon: Component; title: string; description: string; note?: string; known?: boolean }>(), {
  note: undefined,
  known: true,
})
</script>

<template>
  <div class="mx-auto grid w-full max-w-2xl pt-6 md:pt-16">
    <EmptyState v-if="known" :icon="icon" :title="title" :description="description">
      <slot />
    </EmptyState>
    <p v-if="note" class="px-4 pt-4 text-center text-sm text-muted-foreground">{{ note }}</p>
  </div>
</template>
