<script setup lang="ts">
import { Search } from 'lucide-vue-next'

import { Input } from '@/shared/ui/input'

/**
 * The search line at the top of a picker (boards 532506, 493818): a magnifier and a quiet field over one hairline —
 * no box and no focus ring, so the list stays the main thing (owner, 27.11: the boxed field was too loud).
 */
const props = defineProps<{ label: string }>()
const search = defineModel<string>({ default: '' })
</script>

<template>
  <div
    class="flex h-10 items-center gap-2 border-b border-border text-muted-foreground focus-within:border-border-strong"
    data-picker-search
  >
    <Search class="size-4 shrink-0" aria-hidden="true" />
    <Input
      v-model="search"
      type="search"
      :aria-label="props.label"
      :placeholder="props.label"
      autocomplete="off"
      class="h-9 flex-1 pointer-coarse:h-10 rounded-none border-0 bg-transparent px-0 text-sm text-foreground shadow-none dark:bg-transparent"
      :class="'focus-visible:border-0 focus-visible:ring-0 focus-visible:ring-offset-0'"
    />
  </div>
</template>
