<script setup lang="ts">
import type { Component } from 'vue'
import { Check } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'

import { matchParts } from '../../lib/match-parts'

/**
 * One row of the category picker (boards 532506, 494191, 493818): the icon in a 32 px circle, the name, a muted line
 * under it (the month's sum, the path of a subcategory, what a create row does), a tick on a chosen one.
 */
/** `mark` is the search text: its occurrences in the name are highlighted. */
const props = defineProps<{ label: string; icon: Component; picked: boolean; subtitle?: string; mark?: string }>()
const emit = defineEmits<{ pick: [] }>()
</script>

<template>
  <Button
    type="button"
    variant="ghost"
    class="h-auto min-h-12 w-full justify-start gap-2.5 rounded-sm px-2 py-1 text-left text-sm font-medium hover:bg-hover focus-visible:bg-hover md:min-h-10"
    :class="props.picked && 'bg-selected'"
    :aria-pressed="props.picked"
    data-category-row
    @click="emit('pick')"
  >
    <span class="grid size-8 shrink-0 place-items-center rounded-full bg-muted md:size-7 [&_svg]:size-5">
      <component :is="props.icon" aria-hidden="true" />
    </span>
    <span class="grid min-w-0 flex-1">
      <span class="truncate">
        <template v-for="(part, index) in matchParts(props.label, props.mark ?? '')" :key="index">
          <mark v-if="part.hit" class="rounded-xs bg-primary/25 font-semibold text-inherit" data-category-hit>{{ part.text }}</mark>
          <template v-else>{{ part.text }}</template>
        </template>
      </span>
      <span v-if="props.subtitle" class="truncate text-xs font-normal text-muted-foreground">{{ props.subtitle }}</span>
    </span>
    <Check v-if="props.picked" class="size-4 shrink-0" aria-hidden="true" />
  </Button>
</template>
