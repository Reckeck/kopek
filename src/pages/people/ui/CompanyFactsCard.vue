<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'

import { Card } from '@/shared/ui/card'

import type { CompanyFact } from '../lib/company-facts'
import PeopleCardHeader from './PeopleCardHeader.vue'

/**
 * A card of a company's page (board 860507 / 1015558): its title (with «Изменить ›» where it edits), then one line per
 * fact — the name muted on the left, the value on the right — with no hairline under the last; `#after` adds a row.
 */
const props = defineProps<{ title: string; facts: CompanyFact[]; link?: string; to?: RouteLocationRaw }>()
const emit = defineEmits<{ action: [] }>()
defineSlots<{ after?(): unknown }>()
</script>

<template>
  <Card flush class="overflow-hidden" :data-company-card="props.title">
    <PeopleCardHeader :title="props.title" :link="props.link" :to="props.to" @action="emit('action')" />
    <ul class="px-4 pb-2 [&>li:last-child]:border-b-0">
      <li v-for="fact in props.facts" :key="fact.key" class="flex min-h-11 items-center justify-between gap-3 border-b border-border py-2.5 text-sm" :data-company-fact="fact.key">
        <span class="min-w-0 shrink-0 text-muted-foreground">{{ fact.label }}</span>
        <span class="min-w-0 truncate text-right font-medium">{{ fact.value }}</span>
      </li>
      <slot name="after" />
    </ul>
  </Card>
</template>
