<script setup lang="ts">
import { useResetAfterClose } from '@/shared/lib/close-reset'
import { AdaptivePanel } from '@/shared/ui/adaptive-panel'
import { PickerSearch } from '@/shared/ui/picker-search'

/**
 * Choosing one item: a search field, then the list in the default slot. A bottom sheet on a phone,
 * a popover under the trigger and at least as wide as it on a desktop (`AdaptivePanel`). The
 * trigger goes in the `trigger` slot.
 */
const props = defineProps<{ title: string; searchLabel: string; overlay: string }>()
const open = defineModel<boolean>('open', { default: false })
const search = defineModel<string>('search', { default: '' })
/** Each opening starts with an empty search; the closing list keeps what was typed while it slides away. */
useResetAfterClose(open, () => (search.value = ''))
</script>

<template>
  <AdaptivePanel v-model:open="open" :title="props.title" :overlay="props.overlay" width="w-(--reka-popover-trigger-width) min-w-80">
    <template #trigger><slot name="trigger" /></template>
    <template #header>
      <PickerSearch v-model="search" :label="props.searchLabel" />
    </template>
    <slot />
  </AdaptivePanel>
</template>
