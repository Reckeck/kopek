<script lang="ts" setup>
/**
 * The app's toasts (owner, 24.12): a compact dark pill at the top centre — the kind's icon in its colour, the text on
 * one line, an action («Отменить») inline and on desktop the «×» at the end of the line (styles.css, «Toasts»).
 * The colours are `--toast-*` (styles.css): the toast is the inverse surface, so each theme takes the other's shade.
 * Every kind sets its `--<kind>-*` to that surface: with `rich-colors` an unset kind (info, warning) fell back to
 * sonner's own tinted scheme, where the title went blue and the action link nearly vanished (owner, 01.12).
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

/** The Undo action reads as a link on the inverse toast, the reason follows the title; a caller's own options win. */
const toastOptions = computed<ToasterProps['toastOptions']>(() => ({
  ...props.toastOptions,
  classes: {
    actionButton: '!bg-transparent !font-semibold !text-inverse-foreground !px-1 underline',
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
      '--border-radius': '1.25rem',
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
