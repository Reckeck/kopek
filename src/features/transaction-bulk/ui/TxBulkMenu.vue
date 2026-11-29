<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import type { UiAction } from '@/shared/ui/context-menu'
import { Dialog } from '@/shared/ui/dialog'
import { ListRow } from '@/shared/ui/list-row'
import { visibleActions } from '@/shared/ui/context-menu'

/**
 * The phone's «Ещё» of the picked operations (board 372710): «3 операции · −5 550 ₽» over the rows of
 * the mockup's list row — an icon circle, the action, a hint under it, `›` where it leads to a picker.
 */
const props = defineProps<{ title: string; actions: UiAction[] }>()
const open = defineModel<boolean>('open', { required: true })

function pick(action: UiAction) {
  open.value = false
  action.run?.()
}
const ROW = 'w-full gap-3 rounded-sm px-0 py-0.5'
</script>

<template>
  <Dialog :open="open" :title="props.title" size="confirm" overlay="tx-bulk-menu" plain @update:open="open = $event">
    <template v-if="$slots.title" #title><slot name="title" /></template>
    <ul class="grid" data-tx-bulk-menu>
      <li v-for="action in visibleActions(props.actions)" :key="action.id" class="border-b border-border last:border-b-0">
        <Button
          variant="ghost"
          size="block"
          :class="[ROW, action.destructive && 'text-destructive hover:text-destructive']"
          :disabled="Boolean(action.disabled)"
          :data-tx-bulk-action="action.id"
          @click="pick(action)"
        >
          <ListRow :icon="action.icon" :title="action.label" :subtitle="action.hint" size="large" class="min-w-0 flex-1" />
          <ChevronRight v-if="action.opens" class="size-4.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        </Button>
      </li>
    </ul>
  </Dialog>
</template>
