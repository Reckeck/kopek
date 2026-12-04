<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { PICKER_ROW } from '@/shared/ui/interactive'

/**
 * A line of the filter (board 06 «Фильтр»): what it narrows on the left, muted; what is chosen on the
 * right, strong, then «›». One button, so a picker can open from it (`as-child` triggers).
 */
const props = defineProps<{ label: string; value?: string }>()
</script>

<template>
  <Button
    type="button"
    variant="row"
    :class="PICKER_ROW"
  >
    <span class="shrink-0 text-sm text-muted-foreground">{{ props.label }}</span>
    <span class="flex min-w-0 items-center gap-2">
      <span class="truncate text-sm font-medium" data-filter-row-value><slot>{{ props.value }}</slot></span>
      <ChevronRight class="size-4 shrink-0 text-muted-foreground" />
    </span>
  </Button>
</template>
