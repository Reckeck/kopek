<script setup lang="ts">
import { computed, toRef } from 'vue'
import { X } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from 'reka-ui'

import { useLatePortal } from '@/shared/lib/late-portal'
import { useCoarsePointer, useIsPhone } from '@/shared/lib/phone'
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerTitle } from '@/shared/ui/drawer'

import { dialogWidths, type DialogProps } from './dialog.constants'
import { keepOpenOnToast, keepOpenOnTour } from '@/shared/lib/toast-outside'
import { Scroller } from '@/shared/ui/scroller'

const props = withDefaults(
  defineProps<DialogProps>(),
  { size: 'sheet' },
)

const emit = defineEmits<{ 'update:open': [boolean] }>()

const widths = dialogWidths
/** The portal is made when the dialog opens, so a dialog opened over another one lands above it (`late-portal.ts`). */
const late = useLatePortal(toRef(() => props.open === true))
/** An uncontrolled dialog (no `open`) keeps its portal as before. */
const portalled = computed(() => props.open === undefined || late.value)

const { t } = useI18n()
/** On a phone the same dialog is a sheet from the bottom that a swipe closes. */
const phone = useIsPhone()
const coarse = useCoarsePointer()

/** A `wide` dialog keeps one height while its content loads and changes: full height on a phone, most of the window on a desktop. */
const tall = computed(() => props.size === 'wide')

const FIELD = '[autofocus], input:not([type="hidden"]):not([disabled]), textarea:not([disabled]), select:not([disabled]), [role="combobox"]'

/**
 * Opening lands on the field to fill — the one marked `autofocus`, else the
 * first — not on the close button Reka would pick. A dialog without fields
 * keeps Reka's default.
 */
function focusFirstField(event: Event) {
  const panel = event.currentTarget instanceof HTMLElement ? event.currentTarget : null
  // A touch screen: a focused field opens the keyboard over half the sheet before the
  // user chose to type. Only a field marked `autofocus` (a password: typing is all there
  // is to do) takes it; otherwise the panel does (not the «×» Reka would pick).
  const marked = panel?.querySelector<HTMLElement>('[data-dialog-body] [autofocus]')
  if (coarse.value) {
    event.preventDefault()
    ;(marked ?? panel)?.focus()
    return
  }
  // A field that is not drawn (a `hidden` file input behind a button) cannot take focus: skip it.
  const drawn = (node: HTMLElement) => node.getClientRects().length > 0
  const field = marked ?? [...(panel?.querySelectorAll<HTMLElement>(`[data-dialog-body] :is(${FIELD})`) ?? [])].find(drawn)
  // A plain sheet without fields (a menu): the panel, not the first row or the title's button, so nothing lights up on open.
  if (!field && props.plain) {
    event.preventDefault()
    panel?.focus()
    return
  }
  if (!field) return
  event.preventDefault()
  field.focus()
}
</script>

<template>
  <Drawer v-if="phone" :open="props.open" @update:open="(value) => emit('update:open', value)">
    <DrawerContent
      v-bind="props.description ? {} : { 'aria-describedby': undefined }"
      tabindex="-1"
      :layer="props.overlay"
      :class="tall && 'h-[calc(100dvh-var(--safe-top)-1.5rem)]'"
      @open-auto-focus="focusFirstField"
    >
      <!-- The mockup's `Sheet` (board 32774): no rules, a 20 px title, a 44 px round «×». -->
      <header class="flex items-center gap-3 px-4 pt-3 pb-1">
        <div class="min-w-0 flex-1">
          <DrawerTitle class="truncate heading-section"><slot name="title">{{ props.title }}</slot></DrawerTitle>
          <DrawerDescription v-if="props.description" class="mt-1 text-sm text-muted-foreground">{{ props.description }}</DrawerDescription>
        </div>
        <slot name="actions" />
        <DrawerClose
          class="-mr-1 flex size-11 shrink-0 self-start rounded-full text-foreground [&>svg]:size-5 items-center justify-center transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X class="size-4" />
          <span class="sr-only">{{ t('actions.close') }}</span>
        </DrawerClose>
      </header>

      <Scroller v-if="$slots.default" data-dialog-body class="min-h-0 flex-1 overscroll-contain px-4 pt-3 pb-4">
        <slot />
      </Scroller>

      <!-- Phone: the footer's buttons share one line (Q23), the primary action first (Q56). -->
      <footer
        v-if="$slots.footer"
        class="flex items-center justify-end gap-2 px-4 pt-0 pb-2 [&>button]:h-11 [&>button]:min-w-0 [&>button]:flex-1"
        data-button-row
      >
        <slot name="footer" />
      </footer>
    </DrawerContent>
  </Drawer>

  <DialogRoot v-else :open="props.open" @update:open="(value) => emit('update:open', value)">
    <DialogPortal v-if="portalled">
      <DialogOverlay class="fixed inset-0 z-50 bg-scrim data-[state=open]:animate-overlay-in data-[state=closed]:animate-overlay-out" />
      <DialogContent
        class="fixed left-1/2 top-1/2 z-50 flex max-h-[calc(90dvh-var(--safe-top)-var(--safe-bottom))] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-clip rounded-xl border border-border bg-card text-card-foreground focus:outline-none data-[state=open]:animate-panel-in data-[state=closed]:animate-panel-out"
        :class="[widths[props.size], tall && 'h-[min(46rem,calc(90dvh-var(--safe-top)-var(--safe-bottom)))]']"
        :data-overlay="props.overlay"
        tabindex="-1"
        v-bind="props.description ? {} : { 'aria-describedby': undefined }"
        @open-auto-focus="focusFirstField"
        @pointer-down-outside="keepOpenOnToast"
        @interact-outside="keepOpenOnToast"
        @escape-key-down="keepOpenOnTour"
      >
        <header class="flex items-center gap-3 px-6 pt-5 pb-1">
          <div class="min-w-0 flex-1">
            <DialogTitle class="truncate heading-section"><slot name="title">{{ props.title }}</slot></DialogTitle>
            <DialogDescription v-if="props.description" class="mt-1 text-sm text-muted-foreground">
              {{ props.description }}
            </DialogDescription>
          </div>
          <slot name="actions" />
          <DialogClose
            class="-mr-2 flex size-11 shrink-0 self-start rounded-full text-foreground [&>svg]:size-5 items-center justify-center transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X class="size-4" />
            <span class="sr-only">{{ t('actions.close') }}</span>
          </DialogClose>
        </header>

        <!-- The 8 px scrollbar gutter (fine pointer) comes out of the right padding, so the body and the footer end at one edge. -->
        <Scroller v-if="$slots.default" data-dialog-body class="min-h-0 flex-1 pl-6 pr-6 pointer-fine:pr-4 pt-3 pb-6">
          <slot />
        </Scroller>

        <!-- Boards 971380, 1000421: the footer's buttons are 44 px tall and share the width (Q23, as on a phone). -->
        <footer
          v-if="$slots.footer"
          class="flex items-center justify-end gap-2 px-6 pt-0 pb-6 [&>button]:h-11 [&>button]:min-w-0 [&>button]:flex-1"
          data-button-row
        >
          <slot name="footer" />
        </footer>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

