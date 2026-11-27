<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next'
import { RouterLink, type RouteLocationRaw } from 'vue-router'

/** A card's head on the account page (board 386151, Card header): the title and «Все ›» / «Изменить ›» (or the `link` slot). */
defineProps<{ title: string; link?: string; to?: RouteLocationRaw }>()
</script>

<template>
  <div class="flex items-center justify-between gap-3 px-4 pt-4 pb-2">
    <h3 class="truncate text-base font-medium">{{ title }}</h3>
    <RouterLink
      v-if="to"
      :to="to"
      class="inline-flex shrink-0 items-center gap-0.5 rounded-md text-sm font-medium text-muted-foreground
        hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <slot name="link">{{ link }}</slot>
      <ChevronRight class="size-4" />
    </RouterLink>
  </div>
</template>
