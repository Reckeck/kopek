<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next'

import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { ListRow } from '@/shared/ui/list-row'
import { Spinner } from '@/shared/ui/spinner'

import type { ProfileGroup } from './use-profile-menu'

/**
 * The rows of the profile menu by section (the mockup's `List row`, Leading=Icon): a short label over each section,
 * then rows of one line — a round icon, the title, the row's live status cut short at its end, a count, a chevron
 * when the row leads further, a spinner while an action in place runs. Every row has the same size (Q70); the
 * whole menu fits a 390×844 phone without scrolling. The hover and press fill runs edge to edge of the sheet
 * (owner, Q18 c), never cut at the text.
 */
const props = defineProps<{ groups: ProfileGroup[] }>()

const ROW = 'gap-3 rounded-none py-0 -mx-4 w-[calc(100%+2rem)] px-4 md:-mx-6 md:w-[calc(100%+3rem)] md:px-6'
/** «Забыть на этом устройстве» removes the vault from the history: the destructive token, as the other destructive actions. */
const DESTRUCTIVE = 'text-destructive hover:text-destructive'
</script>

<template>
  <div class="grid grid-cols-[minmax(0,1fr)]" data-profile-menu>
    <section v-for="group in props.groups" :key="group.id" class="pt-2 first:pt-0" :data-profile-group="group.id">
      <h3 class="pb-1 pt-1 text-xs font-medium text-muted-foreground" data-profile-group-label>{{ group.label }}</h3>
      <ul class="grid grid-cols-[minmax(0,1fr)]">
        <li v-for="entry in group.entries" :key="entry.id">
          <Button
            variant="ghost"
            size="block"
            :class="[ROW, entry.destructive && DESTRUCTIVE]"
            :aria-busy="entry.busy || undefined"
            :data-profile-item="entry.id"
            @click="entry.run()"
          >
            <ListRow :icon="entry.icon" :title="entry.label" size="compact" class="min-w-0 max-w-full flex-auto shrink-0" />
            <span
              v-if="entry.value"
              class="min-w-0 max-w-[45%] shrink-[1000] truncate text-sm text-muted-foreground"
              data-profile-value
            >{{ entry.value }}</span>
            <Badge v-if="entry.badge" class="shrink-0 tabular-nums" data-profile-badge>{{ entry.badge }}</Badge>
            <Spinner v-if="entry.busy" class="size-4.5 shrink-0 text-muted-foreground" />
            <ChevronRight v-else-if="entry.leads" class="size-4.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span v-else-if="entry.value" class="size-4.5 shrink-0" aria-hidden="true" />
          </Button>
        </li>
      </ul>
    </section>
  </div>
</template>
