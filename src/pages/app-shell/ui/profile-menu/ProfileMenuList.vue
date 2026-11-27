<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { ListRow } from '@/shared/ui/list-row'

import type { ProfileEntry } from './use-profile-menu'

/**
 * The rows of the profile menu (the mockup's `List row`, Leading=Icon): a round icon, a title over a hint, a chevron
 * when the row leads further, a rule under every row. The hover and press fill runs edge to edge of its box (owner,
 * Q18 c): `bleed` widens the row over the sheet's side padding, so the fill is never cut at the text.
 */
const props = withDefaults(defineProps<{ entries: ProfileEntry[]; bleed?: boolean; compact?: boolean }>(), {
  bleed: true,
  compact: false,
})

const ROW = 'w-full gap-3 rounded-none py-0.5'
const BLEED = '-mx-4 w-[calc(100%+2rem)] px-4 md:-mx-6 md:w-[calc(100%+3rem)] md:px-6'
</script>

<template>
  <ul class="grid grid-cols-[minmax(0,1fr)]" data-profile-menu>
    <li v-for="entry in props.entries" :key="entry.id" class="border-b border-border last:border-b-0">
      <Button
        variant="ghost"
        size="block"
        :class="[ROW, props.bleed ? BLEED : 'px-4']"
        :data-profile-item="entry.id"
        @click="entry.run()"
      >
        <ListRow :icon="entry.icon" :title="entry.label" :subtitle="entry.hint" :size="props.compact ? 'default' : 'large'" class="min-w-0 flex-1" />
        <ChevronRight v-if="entry.leads" class="size-4.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Button>
    </li>
  </ul>
</template>
