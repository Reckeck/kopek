<script setup lang="ts">
import { computed, useSlots, useTemplateRef } from 'vue'
import { unrefElement, useResizeObserver } from '@vueuse/core'
import { DropdownMenuItem, TabsContent, TabsList, TabsRoot, TabsTrigger } from 'reka-ui'
import { ChevronDown } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { DropdownMenu } from '@/shared/ui/dropdown-menu'
import { MENU_ITEM_CLASS } from '@/shared/ui/context-menu'
import { cn } from '@/shared/lib/utils'

import { SEGMENT_CLASS, SEGMENT_LIST_CLASS, TAB_CLASS, TAB_LIST_CLASS } from './tab-classes'
import type { TabsProps } from './tabs.types'

const props = withDefaults(defineProps<TabsProps>(), { more: () => [], moreLabel: '', fill: false, look: 'pill' })
const TAB = computed(() => (props.look === 'segmented' ? SEGMENT_CLASS : TAB_CLASS))
const LIST = computed(() => (props.look === 'segmented' ? SEGMENT_LIST_CLASS : TAB_LIST_CLASS))

/** The strip's own padding, px: left free beside a tab brought into view. */
const STRIP_EDGE = 4

const emit = defineEmits<{ 'update:modelValue': [string] }>()

/** One slot per tab value, and `end` for what stands right of the strip. */
defineSlots<Record<string, () => unknown>>()

const openMore = computed(() => props.more.find((tab) => tab.value === props.modelValue) ?? null)
const slots = useSlots()
// Only tabs with their own slot get a pane: a bare strip (content outside) renders none.
const panes = computed(() => [...props.tabs, ...props.more].filter((tab) => slots[tab.value]))

/** A strip made narrower (a detail panel opened beside it) keeps its chosen tab whole instead of cutting it at the edge. */
const strip = useTemplateRef('strip')
useResizeObserver(strip, () => {
  const list = unrefElement(strip)
  if (!(list instanceof HTMLElement) || list.scrollWidth <= list.clientWidth) return
  const chosen = list.querySelector<HTMLElement>('[role="tab"][data-state="active"]')
  if (!chosen) return
  const [box, tab] = [list.getBoundingClientRect(), chosen.getBoundingClientRect()]
  if (tab.right > box.right) list.scrollLeft += tab.right - box.right + STRIP_EDGE
  else if (tab.left < box.left) list.scrollLeft -= box.left - tab.left + STRIP_EDGE
})
</script>

<template>
  <TabsRoot
    :model-value="props.modelValue"
    @update:model-value="(value) => emit('update:modelValue', String(value))"
  >
    <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <TabsList ref="strip" :class="cn(LIST, props.fill && 'w-full')">
        <TabsTrigger v-for="tab in props.tabs" :key="tab.value" :value="tab.value" :class="cn(TAB, props.fill && 'flex-1 justify-center max-md:px-2 pointer-coarse:h-10')">
          {{ tab.label }}
        </TabsTrigger>
        <DropdownMenu v-if="props.more.length">
          <template #trigger>
            <Button variant="ghost" :class="cn(TAB, 'touch-hit hover:bg-transparent')" :data-state="openMore ? 'active' : 'inactive'" :aria-current="openMore ? 'true' : undefined" data-tabs-more>
              {{ openMore?.label ?? props.moreLabel }}
              <ChevronDown class="size-3.5" aria-hidden="true" />
            </Button>
          </template>
          <DropdownMenuItem
            v-for="tab in props.more"
            :key="tab.value"
            :class="cn(MENU_ITEM_CLASS, tab.value === props.modelValue && 'bg-accent')"
            @select="emit('update:modelValue', tab.value)"
          >
            {{ tab.label }}
          </DropdownMenuItem>
        </DropdownMenu>
      </TabsList>
      <slot name="end" />
    </div>

    <TabsContent v-for="tab in panes" :key="tab.value" :value="tab.value" class="mt-4 focus:outline-none">
      <slot :name="tab.value" />
    </TabsContent>
  </TabsRoot>
</template>
