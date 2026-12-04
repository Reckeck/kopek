<script setup lang="ts">
import type { Component } from 'vue'
import { ChevronRight } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { IconBadge } from '@/shared/ui/icon-badge'
import { PICKER_ROW } from '@/shared/ui/interactive'

/**
 * One way of board «Сменить вид или перенести» (1025591): a 40 px icon circle, the title, what it
 * does under it, a chevron; the row opens the picker of its target. `picked` marks the way chosen.
 */
const props = defineProps<{ icon: Component; title: string; subtitle: string; picked?: boolean }>()
</script>

<template>
  <Button
    type="button"
    variant="row"
    :aria-pressed="props.picked"
    :class="[PICKER_ROW, 'justify-start rounded-none border-b border-border last:border-b-0']"
  >
    <IconBadge :icon="props.icon" size="md" />
    <span class="grid min-w-0 flex-1">
      <span class="truncate text-base font-medium">{{ props.title }}</span>
      <span class="truncate text-sm" :class="props.picked ? 'text-foreground' : 'text-muted-foreground'">{{ props.subtitle }}</span>
    </span>
    <ChevronRight class="size-4.5 shrink-0 text-muted-foreground" />
  </Button>
</template>
