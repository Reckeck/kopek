<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import { CARD_HEAD_LINK } from '@/shared/ui/card'

/** A card's head on «Налоги» (board «Tax board»): the title and a link or a small action on its right («Календарь ›»). */
const props = defineProps<{ title: string; link?: string; to?: RouteLocationRaw }>()
defineSlots<{ default?(): unknown }>()
</script>

<template>
  <div class="flex items-center justify-between gap-3 px-4 pt-4 pb-2">
    <h3 class="min-w-0 truncate text-base font-medium">{{ props.title }}</h3>
    <RouterLink
      v-if="props.to && props.link"
      :to="props.to"
      :class="[CARD_HEAD_LINK, 'font-medium']"
    >
      {{ props.link }}
      <ChevronRight class="size-4" />
    </RouterLink>
    <slot />
  </div>
</template>
