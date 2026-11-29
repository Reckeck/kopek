<script setup lang="ts">
import { computed } from 'vue'
import { ContextMenuContent, ContextMenuPortal, ContextMenuRoot, ContextMenuTrigger } from 'reka-ui'

import { MENU_CONTENT_CLASS, resolveActions, visibleActions } from './context-menu.constants'
import type { ContextMenuProps } from './context-menu.types'
import ContextMenuEntries from './ContextMenuEntries.vue'

const props = withDefaults(defineProps<ContextMenuProps>(), { disabled: false, lazy: false })
const lazy = computed(() => props.lazy || typeof props.actions === 'function')
const off = computed(() => props.disabled || (!lazy.value && !visibleActions(resolveActions(props.actions)).length))
</script>

<template>
  <!-- Right click or Shift+F10 / the Menu key on the focused element opens it. -->
  <ContextMenuRoot :modal="false">
    <!-- `data-context-trigger`: the shell's block of the WebView menu leaves this event to the menu (it opens a tick later). -->
    <ContextMenuTrigger as-child :disabled="off" :data-context-trigger="off ? undefined : ''">
      <slot />
    </ContextMenuTrigger>
    <ContextMenuPortal>
      <ContextMenuContent :class="MENU_CONTENT_CLASS" data-context-menu>
        <!-- Rendered only while open: a lazy source is called here. -->
        <ContextMenuEntries :actions="resolveActions(props.actions)" />
      </ContextMenuContent>
    </ContextMenuPortal>
  </ContextMenuRoot>
</template>
