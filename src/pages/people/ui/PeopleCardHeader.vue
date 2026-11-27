<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next'
import { RouterLink, type RouteLocationRaw } from 'vue-router'

/** A People card's head (board 847604: padding 16 at the top, title 16 Medium, action 14 with a chevron 16). */
defineProps<{ title: string; subtitle?: string; link?: string; to?: RouteLocationRaw }>()
defineSlots<{ subtitle?(): unknown }>()
</script>

<template>
  <div class="flex items-start justify-between gap-3 px-4 pt-4 pb-2">
    <div class="min-w-0">
      <h3 class="text-base font-medium">{{ title }}</h3>
      <p v-if="subtitle || $slots.subtitle" class="truncate text-xs text-muted-foreground">
        <slot name="subtitle">{{ subtitle }}</slot>
      </p>
    </div>
    <RouterLink
      v-if="to && link"
      :to="to"
      class="-my-2.5 inline-flex shrink-0 items-center gap-0.5 rounded-md py-2.5 text-sm text-muted-foreground hover:text-foreground
        focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      {{ link }}
      <ChevronRight class="size-4" />
    </RouterLink>
  </div>
</template>
