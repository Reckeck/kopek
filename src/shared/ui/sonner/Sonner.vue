<script lang="ts" setup>
/**
 * The app's toasts (owner, 29.11): each kind has its own colour — a stripe on the left and the icon — and the time
 * left before a toast closes runs out as a strip along its bottom (`--toast-duration`, `TOAST_MS`; the strip stops
 * while the pointer is over the toasts, as the timer does). An error has no strip: it stays until closed.
 * The colours are `--toast-*` (styles.css): the toast is the inverse surface, so each theme takes the other's shade.
 * Every kind sets its `--<kind>-*` to that surface: with `rich-colors` an unset kind (info, warning) fell back to
 * sonner's own tinted scheme, where the title went blue and the action link nearly vanished (owner, 01.12).
 * The «×» sits on the right corner, as in the dialogs, away from the kind's stripe on the left.
 */
import { CircleCheck, CircleX, Info, LoaderCircle, TriangleAlert, X } from 'lucide-vue-next'
import { computed } from 'vue'
import type { ToasterProps } from 'vue-sonner'
import { Toaster } from 'vue-sonner'
// vue-sonner 2 ships its styles apart; without them the toasts render below the
// window, where `body { overflow: hidden }` hides every one of them.
import 'vue-sonner/style.css'
import { TOAST_MS } from '@/shared/lib/notify'
import { cn } from '@/shared/lib/utils'

const props = defineProps<ToasterProps>()

/** The Undo action reads as a link on the inverse toast, the title stands above the text; a caller's own options win. */
const toastOptions = computed<ToasterProps['toastOptions']>(() => ({
  ...props.toastOptions,
  classes: {
    actionButton: '!bg-transparent !font-semibold !text-inverse-foreground underline',
    title: '!font-semibold',
    description: '!text-inverse-foreground/80',
    ...props.toastOptions?.classes,
  },
}))
</script>

<template>
  <Toaster
    :class="cn('toaster group', props.class)"
    :style="{
      '--normal-bg': 'var(--surface-inverse)',
      '--normal-text': 'var(--inverse-foreground)',
      '--normal-border': 'var(--surface-inverse)',
      '--border-radius': 'var(--radius-md)',
      '--success-bg': 'var(--surface-inverse)',
      '--success-text': 'var(--inverse-foreground)',
      '--success-border': 'var(--surface-inverse)',
      '--error-bg': 'var(--surface-inverse)',
      '--error-text': 'var(--inverse-foreground)',
      '--error-border': 'var(--surface-inverse)',
      '--info-bg': 'var(--surface-inverse)',
      '--info-text': 'var(--inverse-foreground)',
      '--info-border': 'var(--surface-inverse)',
      '--warning-bg': 'var(--surface-inverse)',
      '--warning-text': 'var(--inverse-foreground)',
      '--warning-border': 'var(--surface-inverse)',
      '--toast-duration': `${TOAST_MS}ms`,
    }"
    v-bind="props"
    :duration="props.duration ?? TOAST_MS"
    :close-button-position="props.closeButtonPosition ?? 'top-right'"
    :toast-options="toastOptions"
  >
    <template #success-icon>
      <CircleCheck class="size-4" />
    </template>
    <template #info-icon>
      <Info class="size-4" />
    </template>
    <template #warning-icon>
      <TriangleAlert class="size-4" />
    </template>
    <template #error-icon>
      <CircleX class="size-4" />
    </template>
    <template #loading-icon>
      <LoaderCircle class="size-4 animate-spin" />
    </template>
    <template #close-icon>
      <X class="size-4" />
    </template>
  </Toaster>
</template>
