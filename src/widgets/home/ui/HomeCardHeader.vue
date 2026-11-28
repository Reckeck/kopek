<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next'
import { RouterLink, type RouteLocationRaw } from 'vue-router'

/**
 * A Home card's head (board 459404: title 16/24 Medium, action 14 Medium, 16 top, 8 to the content): the title, a line under
 * it and the way to the full screen («План ›»). `linkedSubtitle`: the line is a total of that screen («112 300 из 140 000»)
 * and leads there too (LINKS-AUDIT §4).
 */
defineProps<{ title: string; subtitle?: string; link?: string; to?: RouteLocationRaw; linkedSubtitle?: boolean }>()
defineSlots<{ link?(): unknown; subtitle?(): unknown }>()
</script>

<template>
  <div class="flex items-start justify-between gap-3 px-4 pt-4 pb-2">
    <div class="min-w-0">
      <h3 class="text-base font-medium">{{ title }}</h3>
      <RouterLink
        v-if="linkedSubtitle && to && (subtitle || $slots.subtitle)"
        :to="to"
        tabindex="-1"
        class="block truncate rounded-sm text-xs text-muted-foreground hover:text-foreground hover:underline"
        data-home-head-total
      >
        <slot name="subtitle">{{ subtitle }}</slot>
      </RouterLink>
      <p v-else-if="subtitle || $slots.subtitle" class="truncate text-xs text-muted-foreground">
        <slot name="subtitle">{{ subtitle }}</slot>
      </p>
    </div>
    <RouterLink
      v-if="to"
      :to="to"
      class="inline-flex shrink-0 items-center gap-0.5 rounded-md text-sm font-medium text-muted-foreground hover:text-foreground
        focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <slot name="link">{{ link }}</slot>
      <ChevronRight class="size-4" />
    </RouterLink>
  </div>
</template>
