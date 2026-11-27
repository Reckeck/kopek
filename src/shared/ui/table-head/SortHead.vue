<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ArrowDown, ArrowUp } from 'lucide-vue-next'

import type { SortDir } from '@/shared/lib/table-view'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { TableHead } from '@/shared/ui/table'

/**
 * A header cell of a desktop table that sorts by a click: the first click goes ascending, the next descending, the
 * third turns the sort off. `dir` is the column's current direction (`null`: not sorted); the arrow shows it and
 * `aria-sort` tells a screen reader. Without `sortable` it is a plain header cell. The `trail` slot sits right after the label
 * (the columns menu of the first column).
 */
const props = withDefaults(defineProps<{ label: string; dir?: SortDir | null; sortable?: boolean; align?: 'left' | 'right' }>(), {
  dir: null,
  sortable: true,
  align: 'left',
})
const emit = defineEmits<{ sort: [] }>()
const { t } = useI18n()
const ariaSort = () => (props.dir === 'asc' ? 'ascending' : props.dir === 'desc' ? 'descending' : undefined)
</script>

<template>
  <TableHead
    :aria-sort="ariaSort()"
    :class="cn('text-xs font-medium text-muted-foreground shadow-[inset_0_-1px_0_var(--color-border)]', props.align === 'right' && 'text-right')"
    data-sort-head
  >
    <div :class="cn('flex items-center gap-1', props.align === 'right' && 'justify-end')">
      <Button
        v-if="props.sortable"
        variant="ghost"
        size="sm"
        :class="
          cn(
            'h-7 gap-1 px-2 text-xs font-medium text-muted-foreground hover:bg-transparent hover:text-foreground',
            props.dir && 'text-foreground',
            props.align === 'right' ? '-mr-2 flex-row-reverse' : '-ml-2',
          )
        "
        :aria-label="t('ui.sortBy', { column: props.label })"
        :data-sort-dir="props.dir ?? undefined"
        @click="emit('sort')"
      >
        {{ props.label }}
        <ArrowUp v-if="props.dir === 'asc'" class="size-3.5" />
        <ArrowDown v-else-if="props.dir === 'desc'" class="size-3.5" />
        <span v-else class="size-3.5" aria-hidden="true" />
      </Button>
      <span v-else>{{ props.label }}</span>
      <slot name="trail" />
    </div>
  </TableHead>
</template>
