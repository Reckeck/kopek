<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Check, Columns3 } from 'lucide-vue-next'
import { DropdownMenuCheckboxItem, DropdownMenuItemIndicator } from 'reka-ui'

import { MENU_ITEM_CLASS } from '@/shared/ui/context-menu'
import { Button } from '@/shared/ui/button'
import { DropdownMenu } from '@/shared/ui/dropdown-menu'

/**
 * «Столбцы»: the menu in a table's header that hides and shows its columns. The menu stays open while ticking, the name
 * column (`locked`) is shown and cannot be unticked. The state lives in `useTableView`.
 */
const props = defineProps<{ columns: { id: string; label: string; locked?: boolean }[]; shown: (id: string) => boolean }>()
const emit = defineEmits<{ toggle: [id: string] }>()
const { t } = useI18n()
</script>

<template>
  <DropdownMenu>
    <template #trigger>
      <Button variant="ghost" size="icon-xs" class="shrink-0 text-muted-foreground" :aria-label="t('ui.columns')" data-columns-menu>
        <Columns3 class="size-4" />
      </Button>
    </template>
    <DropdownMenuCheckboxItem
      v-for="column in props.columns"
      :key="column.id"
      :model-value="props.shown(column.id)"
      :disabled="column.locked"
      :class="MENU_ITEM_CLASS"
      :data-column-toggle="column.id"
      @select.prevent="emit('toggle', column.id)"
    >
      <span class="grid size-4 place-items-center">
        <DropdownMenuItemIndicator><Check class="size-4" /></DropdownMenuItemIndicator>
      </span>
      {{ column.label }}
    </DropdownMenuCheckboxItem>
  </DropdownMenu>
</template>
