<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { ListRow } from '@/shared/ui/list-row'

import type { ProfileEntry } from './use-profile-menu'

/** The rows of the profile menu (the mockup's `List row`, Leading=Icon): a round icon, a title over a hint, a chevron when the row leads further, a rule under every row. */
defineProps<{ entries: ProfileEntry[] }>()

const ROW = 'w-full gap-3 rounded-sm px-0 py-0.5'
</script>

<template>
  <ul class="grid" data-profile-menu>
    <li v-for="entry in entries" :key="entry.id" class="border-b border-border last:border-b-0">
      <Button variant="ghost" size="block" :class="ROW" :data-profile-item="entry.id" @click="entry.run()">
        <ListRow :icon="entry.icon" :title="entry.label" :subtitle="entry.hint" size="large" class="min-w-0 flex-1" />
        <ChevronRight v-if="entry.leads" class="size-4.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Button>
    </li>
  </ul>
</template>
