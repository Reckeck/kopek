<script setup lang="ts">
import type { Component } from 'vue'
import { ChevronRight } from 'lucide-vue-next'
import { RouterLink, type RouteLocationRaw } from 'vue-router'

import { Button } from '@/shared/ui/button'
import { EntityMenu } from '@/shared/ui/entity-menu'
import { ListRow, type ListRowTone } from '@/shared/ui/list-row'

/**
 * One row of a Home card (board 459404: padding 10/16, gap 12, 16/24 title, 14/20 line, chevron 18): icon, title, line under it,
 * figure; with `to` it is a link with a chevron, with `action` a button with a chevron that emits `open` (a sheet over Home).
 */
defineOptions({ inheritAttrs: false })
const props = defineProps<{
  title: string
  subtitle?: string
  icon?: Component
  tone?: ListRowTone
  to?: RouteLocationRaw
  action?: boolean
  /** What the row stands for: a right click (a long press on touch) lists its actions (`EntityMenu`). */
  entity?: EntityRef | null
}>()
const NONE: EntityRef = { kind: 'tx', id: '' }
const emit = defineEmits<{ open: [] }>()
defineSlots<{ value?(): unknown }>()
</script>

<template>
  <EntityMenu :target="props.entity ?? NONE" :title="title" :description="subtitle" :disabled="!props.entity">
  <RouterLink
    v-if="to"
    v-bind="$attrs"
    :to="to"
    class="flex items-center gap-3 px-4 hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
  >
    <ListRow class="min-w-0 flex-1" size="large" :title="title" :subtitle="subtitle" :icon="icon" :tone="tone">
      <template v-if="$slots.value" #value><slot name="value" /></template>
    </ListRow>
    <ChevronRight class="size-4.5 shrink-0 text-muted-foreground" />
  </RouterLink>
  <Button v-else-if="action" v-bind="$attrs" variant="ghost" size="block" class="w-full gap-3 rounded-none px-4 hover:bg-muted/50" @click="emit('open')">
    <ListRow class="min-w-0 flex-1" size="large" :title="title" :subtitle="subtitle" :icon="icon" :tone="tone">
      <template v-if="$slots.value" #value><slot name="value" /></template>
    </ListRow>
    <ChevronRight class="size-4.5 shrink-0 text-muted-foreground" />
  </Button>
  <ListRow v-else v-bind="$attrs" class="px-4" size="large" :title="title" :subtitle="subtitle" :icon="icon" :tone="tone">
    <template v-if="$slots.value" #value><slot name="value" /></template>
  </ListRow>
  </EntityMenu>
</template>
