<script setup lang="ts">
import type { Component } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import { ChevronRight } from 'lucide-vue-next'

import { ListRow } from '@/shared/ui/list-row'

/** A bill item's row (mockup List row): icon, name, what it is made of, the sum and a chevron; it opens the item. */
const props = defineProps<{ to: RouteLocationRaw; title: string; subtitle?: string; icon: Component; negative?: boolean }>()
defineSlots<{ value(): unknown }>()
</script>

<template>
  <RouterLink
    :to="props.to"
    class="flex items-center gap-3 px-4 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset
      pointer-fine:hover:bg-muted/50"
    data-utility-row
  >
    <ListRow class="min-w-0 flex-1" size="large" :title="props.title" :subtitle="props.subtitle" :icon="props.icon" :tone="props.negative ? 'negative' : 'ink'">
      <template #value><slot name="value" /></template>
    </ListRow>
    <ChevronRight class="size-4.5 shrink-0 text-tertiary" />
  </RouterLink>
</template>
