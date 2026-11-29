<script setup lang="ts">
import { useResetAfterClose } from '@/shared/lib/close-reset'
import { AdaptivePanel } from '@/shared/ui/adaptive-panel'
import { PickerSearch } from '@/shared/ui/picker-search'

/**
 * Choosing one item: a search field, then the list in the default slot. A bottom sheet on a phone,
 * a popover under the trigger and at least as wide as it on a desktop (`AdaptivePanel`). The
 * trigger goes in the `trigger` slot. `width`: the desktop popover's width classes (a list that sizes itself to its
 * content up to a maximum). `boundary`: the element the desktop popover keeps inside (a dialog). ↓ in the search field moves to the first row of the list.
 */
const props = withDefaults(defineProps<{ title: string; searchLabel: string; overlay: string; width?: string; boundary?: HTMLElement | null }>(), {
  width: 'w-(--reka-popover-trigger-width) min-w-80',
  boundary: null,
})
const open = defineModel<boolean>('open', { default: false })
const search = defineModel<string>('search', { default: '' })
/** Each opening starts with an empty search; the closing list keeps what was typed while it slides away. */
useResetAfterClose(open, () => (search.value = ''))

/** The first row of the list below the search: a pick row (`aria-pressed`) or a line of a tree. */
function focusFirstRow(event: KeyboardEvent) {
  const panel = (event.currentTarget as HTMLElement).closest('[data-slot="popover-content"], [role="dialog"]')
  const row = panel?.querySelector<HTMLElement>('button[aria-pressed], [data-tree-row]')
  if (!row) return
  event.preventDefault()
  row.focus()
}
</script>

<template>
  <AdaptivePanel v-model:open="open" :title="props.title" :overlay="props.overlay" :width="props.width" :boundary="props.boundary">
    <template #trigger><slot name="trigger" /></template>
    <template #header>
      <PickerSearch v-model="search" :label="props.searchLabel" @keydown.down="focusFirstRow" />
    </template>
    <slot />
  </AdaptivePanel>
</template>
