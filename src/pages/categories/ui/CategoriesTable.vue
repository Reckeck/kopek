<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import type { CategoryNode, CategorySection } from '@/entities/category'
import { Card } from '@/shared/ui/card'
import { Table, TableBody, TableHead, TableHeader, TableRow } from '@/shared/ui/table'

import { useCategoryDrag } from '../model/use-category-drag'
import AddChildRow from './AddChildRow.vue'
import CategoryTableRow from './CategoryTableRow.vue'
import SectionRow from './SectionRow.vue'

/**
 * Every category of a desktop in one table (owner, 27.11; the tree of board 523587): «Траты» and «Доходы» as groups,
 * each under its head with «Добавить ›»; the columns are the category, its kind, its mark, its rules and «⋯». A parent
 * opens with its ⌄ to its subcategories on an indented level, closed by «Добавить подкатегорию». A row picks the
 * category for the panel beside (`select`); the picked one is filled. A row dragged onto another category goes inside
 * it; dropped on a section's head, a subcategory becomes a category of its own.
 */
/** `narrow`: the panel is open beside it — the kind column steps aside (the panel names the kind). */
const props = defineProps<{ spend: CategoryNode[]; income: CategoryNode[]; picked: string | null; narrow?: boolean }>()
const emit = defineEmits<{
  select: [key: string]
  add: [group: CategoryGroup]
  addChild: [parent: Category]
  edit: [category: Category]
  delete: [category: Category]
  move: [category: Category]
}>()
const { t } = useI18n()
const drag = useCategoryDrag()

const SECTIONS: readonly { id: CategorySection; group: CategoryGroup }[] = [
  { id: 'spend', group: 'daily' },
  { id: 'income', group: 'income' },
]
const HEAD = 'h-9 text-xs font-normal text-muted-foreground'

const expanded = ref(new Set<string>())
function toggle(key: string) {
  const next = new Set(expanded.value)
  if (!next.delete(key)) next.add(key)
  expanded.value = next
}
// A picked subcategory shows inside its open parent.
watch(
  () => props.picked,
  (key) => {
    const parent = [...props.spend, ...props.income].find((node) => node.children.some((child) => child.category.key === key))
    if (parent && !expanded.value.has(parent.category.key)) toggle(parent.category.key)
  },
  { immediate: true },
)

/** The drag bindings of a row: it can be dragged, and a row is a target. */
function dragOf(node: CategoryNode) {
  const key = node.category.key
  return {
    draggable: true,
    onDragstart: (event: DragEvent) => drag.start(node.category, event),
    onDragenter: (event: DragEvent) => drag.enter(key, event),
    onDragover: (event: DragEvent) => drag.enter(key, event),
    onDragleave: () => drag.leave(key),
    onDrop: () => drag.drop(key),
    onDragend: drag.end,
  }
}
const headDrop = {
  onDragenter: (event: DragEvent) => drag.enter('', event),
  onDragover: (event: DragEvent) => drag.enter('', event),
  onDragleave: () => drag.leave(''),
  onDrop: () => drag.drop(''),
}
</script>

<template>
  <Card flush class="overflow-hidden" data-categories-table data-tour="categories-spend">
    <Table>
      <TableHeader>
        <TableRow class="hover:bg-transparent">
          <TableHead :class="[HEAD, 'w-[44%] pl-4']">{{ t('categoriesScreen.column.category') }}</TableHead>
          <TableHead v-if="!props.narrow" :class="[HEAD, 'w-[24%]']">{{ t('categoriesScreen.edit.kind') }}</TableHead>
          <TableHead :class="HEAD">{{ t('categoriesScreen.column.mark') }}</TableHead>
          <TableHead :class="[HEAD, 'w-20 text-right']">{{ t('categoriesScreen.tab.rules') }}</TableHead>
          <TableHead :class="[HEAD, 'w-12']"><span class="sr-only">{{ t('actions.more') }}</span></TableHead>
        </TableRow>
      </TableHeader>
      <TableBody v-for="section in SECTIONS" :key="section.id" :data-categories-section="section.id">
        <SectionRow
          :title="t(`categoriesScreen.${section.id}`)"
          :columns="props.narrow ? 4 : 5"
          :drop-target="drag.over.value === '' && drag.dragged.value !== null && (section.id === 'income') === (drag.dragged.value.group === 'income')"
          v-bind="headDrop"
          @add="emit('add', section.group)"
        />
        <template v-for="node in section.id === 'spend' ? props.spend : props.income" :key="node.category.key">
          <CategoryTableRow
            :node="node"
            :picked="node.category.key === props.picked"
            :narrow="props.narrow"
            :expanded="expanded.has(node.category.key)"
            :drop-target="drag.over.value === node.category.key"
            :drag="dragOf(node)"
            @select="emit('select', node.category.key)"
            @toggle="toggle(node.category.key)"
            @edit="emit('edit', node.category)"
            @delete="emit('delete', node.category)"
            @add-child="emit('addChild', node.category)"
            @move="emit('move', node.category)"
          />
          <template v-if="node.children.length && expanded.has(node.category.key)">
            <CategoryTableRow
              v-for="child in node.children"
              :key="child.category.key"
              :node="child"
              :depth="1"
              :picked="child.category.key === props.picked"
              :narrow="props.narrow"
              :drag="dragOf(child)"
              @select="emit('select', child.category.key)"
              @edit="emit('edit', child.category)"
              @delete="emit('delete', child.category)"
              @move="emit('move', child.category)"
            />
            <AddChildRow v-if="!node.category.archived" :columns="props.narrow ? 4 : 5" table @add="emit('addChild', node.category)" />
          </template>
        </template>
      </TableBody>
    </Table>
  </Card>
</template>
