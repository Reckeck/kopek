<script setup lang="ts">
import { Scroller } from '@/shared/ui/scroller'

/** Kept for the shadcn name: a Scroller (the one scroll primitive) with the fade; no custom scrollbar of its own. */
</script>

<template>
  <Scroller data-slot="scroll-area" class="relative">
    <slot />
  </Scroller>
</template>
