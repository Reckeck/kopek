<script setup lang="ts">
import { RouterLink, type RouteLocationRaw } from 'vue-router'

import { Card } from '@/shared/ui/card'
import { Interactive } from '@/shared/ui/interactive'

/**
 * One figure tile of Home's summary: a card that leads to the screen behind its figure when it has `to` (LINKS-AUDIT,
 * Home: «Можно потратить» → the pace, «Капитал» → Capital, «Ближайший платёж» → its item). The figure underlines on
 * hover, nothing moves (rule 17). The caller's class (padding, tone) goes on the card.
 */
defineOptions({ inheritAttrs: false })
defineProps<{ to?: RouteLocationRaw | null }>()
</script>

<template>
  <Interactive v-if="to" as-child kind="card" class="group/tile">
    <RouterLink :to="to" class="block min-w-0 rounded-lg bg-card" data-home-tile-link>
      <Card flush v-bind="$attrs" class="h-full bg-transparent [&_.figure]:underline-offset-4 group-hover/tile:[&_.figure]:underline"><slot /></Card>
    </RouterLink>
  </Interactive>
  <Card v-else flush v-bind="$attrs"><slot /></Card>
</template>
