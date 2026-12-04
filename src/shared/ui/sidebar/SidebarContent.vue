<script setup lang="ts">
import type { HTMLAttributes } from "vue"
import { cn } from '@/shared/lib/utils'
import { Scroller } from '@/shared/ui/scroller'

const props = defineProps<{
  class?: HTMLAttributes["class"]
}>()
</script>

<template>
  <Scroller
    :gutter="false"
    data-slot="sidebar-content"
    data-sidebar="content"
    :class="cn('flex min-h-0 flex-1 flex-col gap-2 overflow-x-hidden group-data-[collapsible=icon]:overflow-hidden', props.class)"
  >
    <slot />
  </Scroller>
</template>
