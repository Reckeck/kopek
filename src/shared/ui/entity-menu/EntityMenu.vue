<script setup lang="ts">
import { useEntityMenu } from '@/shared/ui/entity-link'
import { RowMenu } from '@/shared/ui/row-menu'

import type { EntityMenuProps } from './entity-menu.types'

/**
 * A row or card of an entity with its menu: «Открыть», the card's actions, the row's own — on right click (and
 * Shift+F10 / the Menu key), on touch by a long press. Wraps the row without an element of its own.
 */
const props = withDefaults(defineProps<EntityMenuProps>(), { actions: () => [], open: undefined, description: undefined, disabled: false })
defineSlots<{ default(): unknown }>()
const menuOf = useEntityMenu()
const actions = () => menuOf(props.target, props.title, { actions: props.actions, open: props.open })
</script>

<template>
  <RowMenu :actions="actions" :disabled="props.disabled" :sheet="{ title: props.title, description: props.description }">
    <slot />
  </RowMenu>
</template>
