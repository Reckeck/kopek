<script setup lang="ts">
import { computed } from 'vue'
import { X } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'

import { useIsPhone } from '@/shared/lib/phone'
import { cn } from '@/shared/lib/utils'
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '@/shared/ui/popover'
import { Drawer, DrawerClose, DrawerContent, DrawerFooter, DrawerHeader, DrawerTitle, DrawerTrigger } from '@/shared/ui/drawer'

/**
 * A panel opened from a button: a bottom sheet on a phone (rule 16; the dialogs' `Drawer` — a grab handle, a swipe down closes it), a popover next to the trigger
 * on a desktop, so a short list or a few fields do not stretch across the whole screen. `header`
 * goes above the scrolling body (a search field), `footer` below it. The body keeps a 4 px inset
 * so focus rings of its fields are not clipped by the scroller. The popover centres on its trigger (owner, 27.11); a
 * row at the window's edge passes `align="end"`. `anchor` points the popover at another element (a whole field instead of the small
 * trigger) and `side` fixes the side without flipping — a picker that must never cover the field above it; `sheet` forces the
 * bottom sheet where a popover would not fit (a short window).
 * `surface="picker"` is the Picker of board 1097003: the sheet body runs edge to edge; the popover has a 6 px inset,
 * radius 12 and the popover shadow, its rows edge to edge.
 */
const props = withDefaults(
  defineProps<{
    title: string
    overlay: string
    width?: string
    showTitle?: boolean
    align?: 'start' | 'center' | 'end'
    anchor?: HTMLElement | null
    side?: 'top' | 'bottom'
    sheet?: boolean
    /** The element the popover keeps inside instead of the window (a picker in a dialog stays within the dialog). */
    boundary?: HTMLElement | null
    surface?: 'panel' | 'picker'
  }>(),
  { width: 'w-96', showTitle: false, align: 'center', anchor: null, side: undefined, sheet: false, boundary: null, surface: 'panel' },
)
const open = defineModel<boolean>('open', { default: false })
const phone = useIsPhone()
const { t } = useI18n()
const asSheet = computed(() => phone.value || props.sheet)
const picker = computed(() => props.surface === 'picker')
</script>

<template>
  <Drawer v-if="asSheet" v-model:open="open">
    <DrawerTrigger as-child><slot name="trigger" /></DrawerTrigger>
    <DrawerContent :layer="props.overlay" class="max-h-[85dvh] gap-3 px-4 pt-1" :aria-describedby="undefined">
      <!-- The mockup's `Sheet` head (boards 32774, 1084764): a handle, a 20 px title and a 44 px round «×» on one line. -->
      <DrawerHeader class="flex-row items-center gap-3 p-0 text-left">
        <DrawerTitle class="min-w-0 flex-1 truncate heading-section">{{ props.title }}</DrawerTitle>
        <DrawerClose
          class="-mr-1 flex size-11 shrink-0 items-center justify-center rounded-full text-foreground transition-colors hover:bg-accent"
          :class="'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'"
        >
          <X class="size-5" />
          <span class="sr-only">{{ t('actions.close') }}</span>
        </DrawerClose>
      </DrawerHeader>
      <slot name="header" />
      <div :class="picker ? 'min-h-0 flex-1 overflow-y-auto overscroll-contain pb-2' : '-mx-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-2'">
        <slot />
      </div>
      <DrawerFooter v-if="$slots.footer" class="p-0 pb-2">
        <slot name="footer" />
      </DrawerFooter>
    </DrawerContent>
  </Drawer>
  <Popover v-else v-model:open="open">
    <PopoverTrigger as-child><slot name="trigger" /></PopoverTrigger>
    <PopoverAnchor v-if="props.anchor" class="hidden" :reference="props.anchor" />
    <PopoverContent
      :overlay="props.overlay"
      :align="props.align"
      :side="props.side"
      :avoid-collisions="props.side === undefined"
      :collision-boundary="props.boundary ?? undefined"
      :aria-label="props.title"
      :class="
        cn(
          'flex max-h-[min(32rem,var(--reka-popover-content-available-height))] flex-col overflow-hidden',
          picker ? 'max-h-[min(23.25rem,var(--reka-popover-content-available-height))] gap-0.5 rounded-md p-1.5 shadow-popover' : 'gap-2 p-2',
          props.width,
        )
      "
    >
      <p v-if="props.showTitle" class="px-1 pt-1 text-sm font-semibold">{{ props.title }}</p>
      <slot name="header" />
      <div :class="picker ? 'min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]' : 'min-h-0 flex-1 overflow-y-auto p-1 [scrollbar-gutter:stable]'">
        <slot />
      </div>
      <div v-if="$slots.footer" class="flex justify-end gap-2 px-1 pb-1">
        <slot name="footer" />
      </div>
    </PopoverContent>
  </Popover>
</template>
