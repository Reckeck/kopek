<script setup lang="ts">
import { ChevronDown } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'

/**
 * «Архив · N» at the end of a card's list (cash currencies, sub-accounts — Q132): a full-width quiet row that folds
 * the archived rows in and out. The rows themselves go in the default slot and show only while open.
 */
defineOptions({ inheritAttrs: false })
const props = defineProps<{ label: string }>()
const open = defineModel<boolean>('open', { default: false })
</script>

<template>
  <Button
    type="button"
    variant="ghost"
    class="h-12 w-full justify-between rounded-none px-4 text-sm font-normal text-muted-foreground hover:bg-transparent"
    :aria-expanded="open"
    data-archive-fold
    v-bind="$attrs"
    @click="open = !open"
  >
    {{ props.label }}
    <ChevronDown class="size-4.5 shrink-0 transition-transform" :class="open && 'rotate-180'" />
  </Button>
  <slot v-if="open" />
</template>
