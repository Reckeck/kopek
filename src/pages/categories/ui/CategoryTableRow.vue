<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Archive, ArchiveRestore, Pencil, Trash2 } from 'lucide-vue-next'

import type { CategoryNode } from '@/entities/category'
import { useCategoryMutations } from '@/features/category-edit'
import { categoryLabel } from '@/shared/lib/categories'
import { categoryIcon } from '@/shared/lib/category-icons'
import { cn } from '@/shared/lib/utils'
import { ActionMenu } from '@/shared/ui/action-menu'
import { Button } from '@/shared/ui/button'
import type { UiAction } from '@/shared/ui/context-menu'
import { RowMenu } from '@/shared/ui/row-menu'
import { TableCell, TableRow } from '@/shared/ui/table'

import { markOf } from '../lib/categories-tab'

/**
 * One category of the desktop table: the icon and the name (the row picks it), the kind, the mark, how many rules lead
 * to it, and «⋯» — «Изменить», «В архив» / «Вернуть», «Удалить». The whole row takes the hover and the picked fill.
 */
const props = defineProps<{ node: CategoryNode; picked: boolean; narrow?: boolean }>()
const emit = defineEmits<{ select: []; edit: []; delete: [] }>()
const { t } = useI18n()
const { archive } = useCategoryMutations()

const category = computed(() => props.node.category)
const label = computed(() => categoryLabel(category.value, t))
const mark = computed(() => markOf(category.value))
const actions = computed<UiAction[]>(() => [
  { id: 'edit', icon: Pencil, label: t('actions.edit'), opens: true, run: () => emit('edit') },
  {
    id: 'archive',
    icon: category.value.archived ? ArchiveRestore : Archive,
    label: t(category.value.archived ? 'categoriesScreen.actions.restore' : 'categoriesScreen.actions.archive'),
    run: () => archive.mutate({ category: category.value, archived: !category.value.archived }),
  },
  { id: 'delete', icon: Trash2, label: t('actions.delete'), destructive: true, separated: true, opens: true, run: () => emit('delete') },
])
const CELL = 'max-w-0 truncate py-2 text-sm'
</script>

<template>
  <!-- The right click (a long press on touch) lists the same actions as «⋯». -->
  <RowMenu :actions="actions" :sheet="{ title: label }">
  <TableRow
    class="cursor-pointer hover:bg-transparent data-[state=selected]:bg-muted/60 pointer-fine:hover:bg-muted/40"
    :data-state="props.picked ? 'selected' : undefined"
    :data-category-row="category.key"
    @click="emit('select')"
  >
    <TableCell class="max-w-0 p-0 pl-2">
      <Button
        variant="ghost"
        size="block"
        class="w-full gap-3 rounded-none px-2 py-2 hover:bg-transparent active:bg-transparent"
        :aria-pressed="props.picked"
        @click.stop="emit('select')"
      >
        <span class="grid size-9 shrink-0 place-items-center rounded-full bg-muted [&_svg]:size-5">
          <component :is="categoryIcon(category.key)" aria-hidden="true" />
        </span>
        <span class="grid min-w-0">
          <span :class="cn('truncate text-base font-medium', category.archived && 'text-muted-foreground')">{{ label }}</span>
          <span v-if="category.archived" class="truncate text-xs text-muted-foreground">{{ t('categoryTree.sub.archived') }}</span>
        </span>
      </Button>
    </TableCell>
    <TableCell v-if="!props.narrow" :class="[CELL, 'text-muted-foreground']">{{ t(`categoriesScreen.kind.${category.group}`) }}</TableCell>
    <TableCell :class="[CELL, !mark && 'text-muted-foreground']">{{ mark ? t(`categoryTree.sub.${mark}`) : '—' }}</TableCell>
    <TableCell :class="['py-2 text-right text-sm tabular-nums', !props.node.rules && 'text-muted-foreground']">{{ props.node.rules || '—' }}</TableCell>
    <TableCell class="w-12 py-2 pr-3" @click.stop>
      <ActionMenu :actions="actions" :label="t('categoriesScreen.actionsOf', { name: label })" :sheet="{ title: label }" data-category-actions />
    </TableCell>
  </TableRow>
  </RowMenu>
</template>
