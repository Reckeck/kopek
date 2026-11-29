<script setup lang="ts">
import type { Component, StyleValue } from 'vue'

import { CommandItem } from '@/shared/ui/command'

defineOptions({ inheritAttrs: false })

/**
 * A found row (board 432447): 56 px, the icon in a round plate, the title over a second line that says what the hit
 * is (an operation's date and account, a person's balance, a page's section…), a hairline under every row but the
 * last. Value, `data-*` and `@select` pass through to the `CommandItem`; the right end takes an amount or a chevron.
 */
const props = defineProps<{ value: string; icon: Component; title: string; subtitle?: string; iconStyle?: StyleValue }>()
</script>

<template>
  <CommandItem
    v-bind="$attrs"
    :value="props.value"
    class="min-h-14 gap-3 rounded-none border-b border-border px-3 py-2 last:border-b-0"
    data-palette-row
  >
    <span class="grid size-9 shrink-0 place-items-center rounded-full bg-muted" aria-hidden="true">
      <component :is="props.icon" class="size-4.5" :style="props.iconStyle" />
    </span>
    <span class="grid min-w-0 flex-1 leading-tight">
      <span class="truncate font-medium" data-palette-row-title>{{ props.title }}</span>
      <span v-if="props.subtitle" class="mt-0.5 truncate text-xs text-muted-foreground" data-palette-row-subtitle>{{ props.subtitle }}</span>
    </span>
    <slot />
  </CommandItem>
</template>
