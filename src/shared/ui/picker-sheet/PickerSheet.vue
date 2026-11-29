<script setup lang="ts">
import { useResetAfterClose } from '@/shared/lib/close-reset'
import { AdaptivePanel } from '@/shared/ui/adaptive-panel'
import { PickerSearch } from '@/shared/ui/picker-search'

/**
 * Choosing one item (Picker, board 1097003): a borderless search row over a hairline, then the
 * list in the default slot (`PickerSection`, `PickerRow`). A bottom sheet on a phone (boards
 * 532847, 532506), a popover under the trigger on a desktop, as wide as the trigger between
 * 320 and 420 px. `searchable: false` drops the search row (a short list). The trigger goes in
 * the `trigger` slot. `width`: the desktop popover's width classes (a list that sizes itself to its
 * content up to a maximum). `boundary`: the element the desktop popover keeps inside (a dialog). ↓ in the search field moves to the first row of the list.
 */
const props = withDefaults(
  defineProps<{ title: string; searchLabel: string; overlay: string; width?: string; boundary?: HTMLElement | null; searchable?: boolean }>(),
  { width: 'w-(--reka-popover-trigger-width) min-w-80 max-w-[420px]', boundary: null, searchable: true },
)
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
  <AdaptivePanel
    v-model:open="open"
    surface="picker"
    :title="props.title"
    :overlay="props.overlay"
    :width="props.width"
    :boundary="props.boundary"
  >
    <template #trigger><slot name="trigger" /></template>
    <template v-if="props.searchable" #header>
      <PickerSearch v-model="search" :label="props.searchLabel" class="shrink-0 px-2.5" @keydown.down="focusFirstRow" />
    </template>
    <slot />
  </AdaptivePanel>
</template>
