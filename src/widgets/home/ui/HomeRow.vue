<script setup lang="ts">
import type { Component } from 'vue'
import { ChevronRight } from 'lucide-vue-next'
import { RouterLink, type RouteLocationRaw } from 'vue-router'

import { ListRow, type ListRowTone } from '@/shared/ui/list-row'

/** One row of a Home card (board 459404: padding 10/16, gap 12, 16/24 title, 14/20 line, chevron 18): icon, title, line under it, figure; with `to` it is a link with a chevron. */
defineProps<{ title: string; subtitle?: string; icon?: Component; tone?: ListRowTone; to?: RouteLocationRaw }>()
defineSlots<{ value?(): unknown }>()
</script>

<template>
  <RouterLink
    v-if="to"
    :to="to"
    class="flex items-center gap-3 px-4 hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
  >
    <ListRow class="min-w-0 flex-1" size="large" :title="title" :subtitle="subtitle" :icon="icon" :tone="tone">
      <template v-if="$slots.value" #value><slot name="value" /></template>
    </ListRow>
    <ChevronRight class="size-4.5 shrink-0 text-muted-foreground" />
  </RouterLink>
  <ListRow v-else class="px-4" size="large" :title="title" :subtitle="subtitle" :icon="icon" :tone="tone">
    <template v-if="$slots.value" #value><slot name="value" /></template>
  </ListRow>
</template>
