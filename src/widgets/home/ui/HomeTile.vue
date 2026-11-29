<script setup lang="ts">
import { RouterLink, type RouteLocationRaw } from 'vue-router'

import { Card } from '@/shared/ui/card'

/**
 * One figure tile of Home's summary: a card that leads to the screen behind its figure when it has `to` (LINKS-AUDIT,
 * Home: «Можно потратить» → the pace, «Капитал» → Capital, «Ближайший платёж» → its item). The figure underlines on
 * hover, nothing moves (rule 17). The caller's class (padding, tone) goes on the card.
 */
defineOptions({ inheritAttrs: false })
defineProps<{ to?: RouteLocationRaw | null }>()
</script>

<template>
  <RouterLink
    v-if="to"
    :to="to"
    class="group/tile block min-w-0 rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    data-home-tile-link
  >
    <Card flush v-bind="$attrs" class="h-full [&_.figure]:underline-offset-4 group-hover/tile:[&_.figure]:underline"><slot /></Card>
  </RouterLink>
  <Card v-else flush v-bind="$attrs"><slot /></Card>
</template>
