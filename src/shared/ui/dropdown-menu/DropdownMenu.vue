<script setup lang="ts">
import {
  DropdownMenuContent,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuTrigger,
} from 'reka-ui'

import { dropdownMenuAligns, type DropdownMenuProps } from './dropdown-menu.constants'

const props = defineProps<DropdownMenuProps>()

const aligns = dropdownMenuAligns
</script>

<template>
  <DropdownMenuRoot>
    <DropdownMenuTrigger as-child>
      <slot name="trigger" />
    </DropdownMenuTrigger>

    <DropdownMenuPortal>
      <!-- Kept raw: the Reka content node is the scroller (max-h + keyboard focus scroll); a nested Scroller would split its box. -->
      <DropdownMenuContent
        class="z-50 max-h-96 min-w-40 overflow-y-auto rounded-sm border border-border bg-popover p-1 text-popover-foreground shadow-md"
        :align="aligns[props.align ?? 'center']"
        :side-offset="4"
        :collision-padding="8"
      >
        <slot />
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>
