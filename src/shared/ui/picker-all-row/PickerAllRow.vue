<script setup lang="ts">
import type { Component } from 'vue'
import { Layers } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'

/**
 * The «all / any» row at the top of a picker sheet: the same indent and round icon as the item rows under it, so the
 * first row does not read as a stray line of text.
 */
const props = withDefaults(defineProps<{ label: string; active: boolean; icon?: Component }>(), { icon: () => Layers })
const emit = defineEmits<{ pick: [] }>()
</script>

<template>
  <Button
    type="button"
    variant="ghost"
    class="h-auto w-full justify-start gap-3 px-1 py-2 text-left text-base font-medium"
    :class="props.active && 'bg-accent'"
    :aria-pressed="props.active"
    data-picker-all
    @click="emit('pick')"
  >
    <span class="grid size-10 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground [&_svg]:size-5">
      <component :is="props.icon" aria-hidden="true" />
    </span>
    <span class="truncate">{{ props.label }}</span>
  </Button>
</template>
