<script setup lang="ts">
import type { Component } from 'vue'
import { ChevronDown, ChevronRight } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'

/** One of the five buttons of the action bar: an icon, the label and a line with the state under it. */
defineProps<{ icon: Component; label: string; menu?: boolean }>()
</script>

<template>
  <Button variant="outline" class="h-14 w-full min-w-40 justify-start gap-3 px-3 text-left">
    <component :is="icon" class="size-5 shrink-0 text-muted-foreground" />
    <span class="grid min-w-0 flex-1">
      <span class="truncate text-sm font-medium">{{ label }}</span>
      <span class="truncate text-xs font-normal text-muted-foreground"><slot name="state" /></span>
    </span>
    <component :is="menu ? ChevronDown : ChevronRight" class="size-4 shrink-0 text-muted-foreground" />
  </Button>
</template>
