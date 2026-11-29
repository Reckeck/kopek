<script setup lang="ts">
import { ref } from 'vue'
import { Primitive } from 'reka-ui'

import { useLongPress } from '@/shared/lib/long-press'
import { useCoarsePointer } from '@/shared/lib/phone'
import { ActionSheet } from '@/shared/ui/action-menu'
import { ContextMenu, resolveActions, type UiAction } from '@/shared/ui/context-menu'

import type { RowMenuProps } from './row-menu.types'

/**
 * The menu of one row or card that stands for an entity (owner, 27.11): a right click (or Shift+F10 / the Menu
 * key on the focused row) opens it on a computer; on touch a long press raises the same list as a sheet (rule 16).
 * It wraps the row itself — no element of its own, so nothing moves (rule 17); the right click never clicks the row.
 */
const props = withDefaults(defineProps<RowMenuProps>(), { disabled: false, sheet: undefined })
defineSlots<{ default(): unknown }>()

const coarse = useCoarsePointer()
const sheetOpen = ref(false)
/** The sheet mounts on the first hold: a list of rows does not carry a closed drawer each. */
const sheetMounted = ref(false)
const sheetActions = ref<UiAction[]>([])
const hold = useLongPress(
  () => {
    sheetActions.value = resolveActions(props.actions)
    sheetMounted.value = true
    sheetOpen.value = true
  },
  () => !props.disabled,
)
</script>

<template>
  <template v-if="coarse">
    <Primitive as-child v-bind="hold"><slot /></Primitive>
    <ActionSheet v-if="sheetMounted" v-model:open="sheetOpen" :actions="sheetActions" v-bind="props.sheet" />
  </template>
  <ContextMenu v-else :actions="props.actions" :disabled="props.disabled"><slot /></ContextMenu>
</template>
