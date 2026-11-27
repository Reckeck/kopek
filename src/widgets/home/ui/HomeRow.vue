<script setup lang="ts">
import type { Component } from 'vue'
import { ChevronRight } from 'lucide-vue-next'
import { RouterLink, type RouteLocationRaw, useRouter } from 'vue-router'

import { Button } from '@/shared/ui/button'
import { useEntityMenu } from '@/shared/ui/entity-link'
import { RowMenu, useOpenAction } from '@/shared/ui/row-menu'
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
  /** «Открыть» goes where the row leads (`to`) instead of the entity's card; a row with `to` and no entity gets just that. */
  openRow?: boolean
}>()
const router = useRouter()
const menuOf = useEntityMenu()
const openAction = useOpenAction()
const goTo = () => props.to && void router.push(props.to)
const hasMenu = () => Boolean(props.entity || (props.openRow && props.to))
const actions = () =>
  props.entity
    ? menuOf(props.entity, props.title, { open: props.openRow && props.to ? goTo : undefined })
    : [openAction(goTo)]
const emit = defineEmits<{ open: [] }>()
defineSlots<{ value?(): unknown }>()
</script>

<template>
  <RowMenu :actions="actions" :disabled="!hasMenu()" :sheet="{ title, description: subtitle }">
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
  </RowMenu>
</template>
