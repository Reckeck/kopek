<script setup lang="ts">
import type { Component } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import { ChevronRight } from 'lucide-vue-next'

import { ListRow } from '@/shared/ui/list-row'
import { interactiveVariants } from '@/shared/ui/interactive'

/** A row of «Крипто › Ещё» (boards 441535, 1020684): icon, title, a line under it, an optional figure and a chevron; a link. */
const props = defineProps<{ title: string; subtitle?: string; icon: Component; to: RouteLocationRaw }>()
defineSlots<{ value?(): unknown; subtitle?(): unknown }>()
</script>

<template>
  <RouterLink
    :to="props.to"
    class="flex items-center gap-3 px-4" :class="interactiveVariants({ kind: 'row' })"
  >
    <ListRow class="min-w-0 flex-1" size="large" :title="props.title" :subtitle="props.subtitle" :icon="props.icon">
      <template v-if="$slots.subtitle" #subtitle><slot name="subtitle" /></template>
      <template v-if="$slots.value" #value><slot name="value" /></template>
    </ListRow>
    <ChevronRight class="size-4.5 shrink-0 text-tertiary" />
  </RouterLink>
</template>
