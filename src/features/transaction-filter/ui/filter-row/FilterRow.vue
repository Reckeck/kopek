<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'

/**
 * A line of the filter (board 06 «Фильтр»): what it narrows on the left, muted; what is chosen on the
 * right, strong, then «›». One button, so a picker can open from it (`as-child` triggers).
 */
const props = defineProps<{ label: string; value?: string }>()
</script>

<template>
  <Button
    type="button"
    variant="ghost"
    class="h-auto min-h-11 w-full justify-between gap-3 rounded-none px-0 py-3 text-left font-normal hover:bg-transparent
      active:bg-transparent data-[state=open]:bg-transparent"
  >
    <span class="shrink-0 text-sm text-muted-foreground">{{ props.label }}</span>
    <span class="flex min-w-0 items-center gap-2">
      <span class="truncate text-sm font-medium" data-filter-row-value><slot>{{ props.value }}</slot></span>
      <ChevronRight class="size-4 shrink-0 text-muted-foreground" />
    </span>
  </Button>
</template>
