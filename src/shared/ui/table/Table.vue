<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { cn } from '@/shared/lib/utils'
import { Scroller } from '@/shared/ui/scroller'

const props = defineProps<{
  class?: HTMLAttributes['class']
  /** Classes of the scrolling wrapper: a max height makes it the box a sticky header sticks to. */
  containerClass?: HTMLAttributes['class']
}>()
</script>

<template>
  <Scroller orientation="horizontal" data-slot="table-container" :class="cn('relative w-full', props.containerClass)">
    <table data-slot="table" :class="cn('w-full caption-bottom text-sm', props.class)">
      <slot />
    </table>
  </Scroller>
</template>
