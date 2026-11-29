<script setup lang="ts">
import type { SidebarProps } from "."
import { cn } from '@/shared/lib/utils'
import { Sheet, SheetContent } from '@/shared/ui/sheet'
import SheetDescription from '@/shared/ui/sheet/SheetDescription.vue'
import SheetHeader from '@/shared/ui/sheet/SheetHeader.vue'
import SheetTitle from '@/shared/ui/sheet/SheetTitle.vue'
import { computed, onScopeDispose, watch } from "vue"
import { useEventListener } from "@vueuse/core"
import { pushBackLayer } from '@/shared/lib/back-stack'
import { SIDEBAR_WIDTH_MOBILE, useSidebar } from "./utils"

defineOptions({
  inheritAttrs: false,
})

const props = withDefaults(defineProps<SidebarProps>(), {
  side: "left",
  variant: "sidebar",
  collapsible: "offcanvas",
})

const { isMobile, state, openMobile, setOpenMobile, narrow, setOpen } = useSidebar()

/** A narrow window: the open sidebar lies over the page, so it closes like a layer (a tap beside it, Esc, «Back»). */
const overPage = computed(() => narrow.value && !isMobile.value && state.value === 'expanded' && props.collapsible !== 'none')
const fold = () => setOpen(false)
useEventListener(window, 'keydown', (event: KeyboardEvent) => {
  if (overPage.value && event.key === 'Escape' && !event.defaultPrevented) fold()
})
let releaseBack: (() => void) | null = null
watch(overPage, (over) => {
  releaseBack?.()
  releaseBack = over ? pushBackLayer(fold) : null
}, { immediate: true })
onScopeDispose(() => releaseBack?.())
</script>

<template>
  <div
    v-if="collapsible === 'none'"
    data-slot="sidebar"
    :class="cn('bg-sidebar text-sidebar-foreground flex w-(--sidebar-width) flex-col', props.class)"
    v-bind="$attrs"
  >
    <slot />
  </div>

  <Sheet v-else-if="isMobile" :open="openMobile" v-bind="$attrs" @update:open="setOpenMobile">
    <SheetContent
      data-sidebar="sidebar"
      data-slot="sidebar"
      data-mobile="true"
      :side="side"
      class="bg-sidebar text-sidebar-foreground w-(--sidebar-width) p-0 [&>button]:hidden"
      :style="{
        '--sidebar-width': SIDEBAR_WIDTH_MOBILE,
      }"
    >
      <SheetHeader class="sr-only">
        <SheetTitle>Sidebar</SheetTitle>
        <SheetDescription>Displays the mobile sidebar.</SheetDescription>
      </SheetHeader>
      <div class="flex h-full w-full flex-col">
        <slot />
      </div>
    </SheetContent>
  </Sheet>

  <div
    v-else
    class="group peer text-sidebar-foreground hidden md:block"
    data-slot="sidebar"
    :data-state="state"
    :data-collapsible="state === 'collapsed' ? collapsible : ''"
    :data-variant="variant"
    :data-side="side"
  >
    <div v-if="overPage" class="fixed inset-0 z-20 bg-scrim" aria-hidden="true" data-sidebar-scrim @click="fold" />
    <!-- This is what handles the sidebar gap on desktop. No width transition: animating
         it relaid the whole page (and resized every chart) on each frame (rule 17). -->
    <div
      :class="cn(
        'relative w-(--sidebar-width) bg-transparent',
        'group-data-[collapsible=offcanvas]:w-0',
        'group-data-[side=right]:rotate-180',
        // A narrow window keeps the room of the icons: the open sidebar lies over the page.
        // Floating and inset: the rail's room includes the card's 4 px padding and its border, as the fixed panel does.
        variant === 'floating' || variant === 'inset'
          ? cn(narrow && 'w-[calc(var(--sidebar-width-icon)+(--spacing(2))+2px)]', 'group-data-[collapsible=icon]:w-[calc(var(--sidebar-width-icon)+(--spacing(2))+2px)]')
          : cn(narrow && 'w-(--sidebar-width-icon)', 'group-data-[collapsible=icon]:w-(--sidebar-width-icon)'),
      )"
    />
    <div
      :class="cn(
        'fixed inset-y-0 z-10 hidden h-svh w-(--sidebar-width) md:flex',
        overPage && 'z-30',
        side === 'left'
          ? 'left-0 group-data-[collapsible=offcanvas]:left-[calc(var(--sidebar-width)*-1)]'
          : 'right-0 group-data-[collapsible=offcanvas]:right-[calc(var(--sidebar-width)*-1)]',
        // Adjust the padding for floating and inset variants.
        variant === 'floating' || variant === 'inset'
          ? 'p-1 group-data-[collapsible=icon]:w-[calc(var(--sidebar-width-icon)+(--spacing(2))+2px)]'
          : 'group-data-[collapsible=icon]:w-(--sidebar-width-icon) group-data-[side=left]:border-r group-data-[side=right]:border-l',
        props.class,
      )"
      v-bind="$attrs"
    >
      <div
        data-sidebar="sidebar"
        :class="overPage && 'shadow-lg'"
        class="bg-sidebar group-data-[variant=floating]:border-sidebar-border flex h-full w-full flex-col group-data-[variant=floating]:rounded-lg group-data-[variant=floating]:border"
      >
        <slot />
      </div>
    </div>
  </div>
</template>
