<script setup lang="ts">
import type { Component } from 'vue'
import { ChevronRight } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'

/**
 * One way of board «Сменить вид или перенести» (1025591): a 40 px icon circle, the title, what it
 * does under it, a chevron; the row opens the picker of its target. `picked` marks the way chosen.
 */
const props = defineProps<{ icon: Component; title: string; subtitle: string; picked?: boolean }>()
</script>

<template>
  <Button
    type="button"
    variant="ghost"
    :aria-pressed="props.picked"
    class="h-auto w-full justify-start gap-3 rounded-none border-b border-border px-0 py-3 last:border-b-0 text-left font-normal
      hover:bg-transparent active:bg-transparent data-[state=open]:bg-transparent hover:text-foreground"
  >
    <span class="grid size-10 shrink-0 place-items-center rounded-full bg-muted [&_svg]:size-5">
      <component :is="props.icon" />
    </span>
    <span class="grid min-w-0 flex-1">
      <span class="truncate text-base font-medium">{{ props.title }}</span>
      <span class="truncate text-sm" :class="props.picked ? 'text-foreground' : 'text-muted-foreground'">{{ props.subtitle }}</span>
    </span>
    <ChevronRight class="size-4.5 shrink-0 text-muted-foreground" />
  </Button>
</template>
