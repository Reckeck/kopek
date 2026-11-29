<script setup lang="ts">
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronsDownUp, ChevronsUpDown } from 'lucide-vue-next'

import type { CategoryNode, CategorySection } from '@/entities/category'
import { categoryLabel } from '@/shared/lib/categories'
import { useTableView } from '@/shared/lib/use-table-view'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'
import { ColumnsMenu, SortHead } from '@/shared/ui/table-head'

import { markOf, patternsByCategory } from '../lib/category-rules'
import type { useCategoryView } from '../model/use-category-view'
import { useCategoryDrag } from '../model/use-category-drag'
import AddChildRow from './AddChildRow.vue'
import ArchiveRow from './ArchiveRow.vue'
import CategoryTableRow from './CategoryTableRow.vue'
import SectionRow from './SectionRow.vue'

/**
 * Every category of a desktop in one table (owner, 27.11; the tree of board 523587): «Траты» and «Доходы» as groups,
 * each under its head with «Добавить ›»; the columns are the category, its kind, its mark, its rule texts as chips (Q47) and «⋯». A parent
 * opens with its ⌄ to its subcategories on an indented level, closed by «Добавить подкатегорию». A row picks the
 * category for the panel beside (`select`); the picked one is filled. A row dragged onto another category goes inside
 * it; dropped on a section's head, a subcategory becomes a category of its own. At scale (Q46): parents start closed,
 * the head's button opens or closes them all, the section heads stick under the column head, the search (`list`)
 * marks what it matched, and the archived ones wait behind «Показать архив (N)» at the end.
 */
/** `narrow`: the panel is open beside it — the kind column steps aside (the panel names the kind). */
const props = defineProps<{ list: ReturnType<typeof useCategoryView>; rules: CategorizationRule[]; picked: string | null; narrow?: boolean }>()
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
/** Each category's rule texts in the order they run: the chips of the «Правила» column. */
const patterns = computed(() => patternsByCategory(props.rules))

const SECTIONS: readonly { id: CategorySection; group: CategoryGroup }[] = [
  { id: 'spend', group: 'daily' },
  { id: 'income', group: 'income' },
]
/** The kind, the mark and the rules hide (the menu in the header, kept in the browser) and sort (`?sort=col:dir`), top level and subcategories alike. */
const view = useTableView('categories', [{ id: 'category', locked: true }, { id: 'kind' }, { id: 'mark' }, { id: 'rules' }])
const showKind = computed(() => !props.narrow && view.isShown('kind'))
const hiddenIds = computed(() => (showKind.value ? view.hidden.value : [...view.hidden.value, 'kind']))
const span = computed(() => 2 + (showKind.value ? 1 : 0) + (view.isShown('mark') ? 1 : 0) + (view.isShown('rules') ? 1 : 0))
const columnItems = computed(() => [
  { id: 'category', label: t('categoriesScreen.column.category'), locked: true },
  ...(props.narrow ? [] : [{ id: 'kind', label: t('categoriesScreen.edit.kind') }]),
  { id: 'mark', label: t('categoriesScreen.column.mark') },
  { id: 'rules', label: t('categoriesScreen.tab.rules') },
])
const sortValues = {
  category: (node: CategoryNode) => categoryLabel(node.category, t),
  kind: (node: CategoryNode) => t(`categoriesScreen.kind.${node.category.group}`),
  mark: (node: CategoryNode) => {
    const mark = markOf(node.category)
    return mark ? t(`categoryTree.sub.${mark}`) : null
  },
  rules: (node: CategoryNode) => node.rules,
}
const sortedNodes = (nodes: CategoryNode[]) => view.sorted(nodes, sortValues).map((node) => ({ ...node, children: view.sorted(node.children, sortValues) }))
const sorted = computed(() => ({ spend: sortedNodes(props.list.spend.value), income: sortedNodes(props.list.income.value) }))
const HEAD = 'h-9 text-xs font-normal text-muted-foreground'

const expanded = computed(() => props.list.expanded.value)
// A picked subcategory shows inside its open parent.
watch(
  () => props.picked,
  (key) => {
    const parent = [...props.list.spend.value, ...props.list.income.value].find((node) => node.children.some((child) => child.category.key === key))
    if (parent) props.list.open(parent.category.key)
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
  <Card flush class="overflow-clip" data-categories-table data-tour="categories-spend">
    <!-- Fixed layout (Q73): the columns share the card's width, a long head or chip never pushes the table past it. -->
    <Table container-class="overflow-visible" class="table-fixed">
      <TableHeader class="sticky -top-2 z-sticky bg-card">
        <TableRow class="hover:bg-transparent">
          <SortHead
            :label="t('categoriesScreen.column.category')"
            :dir="view.dirOf('category')"
            :class="[HEAD, 'pl-4', narrow ? 'w-[46%]' : 'w-[38%]']"
            @sort="view.cycle('category')"
          >
            <template #trail>
              <Button
                variant="ghost"
                size="icon-sm"
                :aria-label="t(list.allOpen.value ? 'categoriesScreen.collapseAll' : 'categoriesScreen.expandAll')"
                data-categories-toggle-all
                @click.stop="list.toggleAll"
              >
                <component :is="list.allOpen.value ? ChevronsDownUp : ChevronsUpDown" class="size-4" />
              </Button>
              <ColumnsMenu :columns="columnItems" :shown="view.isShown" @toggle="view.toggle" />
            </template>
          </SortHead>
          <SortHead v-if="showKind" :label="t('categoriesScreen.edit.kind')" :dir="view.dirOf('kind')" :class="[HEAD, 'w-[20%]']" @sort="view.cycle('kind')" />
          <SortHead
            v-if="view.isShown('mark')"
            :label="t('categoriesScreen.column.mark')"
            :dir="view.dirOf('mark')"
            :class="[HEAD, narrow ? 'w-[26%]' : 'w-[18%]']"
            @sort="view.cycle('mark')"
          />
          <SortHead
            v-if="view.isShown('rules')"
            :label="t('categoriesScreen.tab.rules')"
            :dir="view.dirOf('rules')"
            :class="HEAD"
            @sort="view.cycle('rules')"
          />
          <TableHead :class="[HEAD, 'w-12 shadow-[inset_0_-1px_0_var(--color-border)]']"><span class="sr-only">{{ t('actions.more') }}</span></TableHead>
        </TableRow>
      </TableHeader>
      <TableBody v-for="section in SECTIONS" :key="section.id" :data-categories-section="section.id">
        <SectionRow
          v-if="!list.searching.value || sorted[section.id].length"
          :title="t(`categoriesScreen.${section.id}`)"
          :columns="span"
          :drop-target="drag.over.value === '' && drag.dragged.value !== null && (section.id === 'income') === (drag.dragged.value.group === 'income')"
          v-bind="headDrop"
          @add="emit('add', section.group)"
        />
        <template v-for="node in sorted[section.id]" :key="node.category.key">
          <CategoryTableRow
            :node="node"
            :picked="node.category.key === props.picked"
            :hidden="hiddenIds"
            :patterns="patterns.get(node.category.key)"
            :expanded="expanded.has(node.category.key)"
            :highlight="list.text.value"
            :drop-target="drag.over.value === node.category.key"
            :drag="dragOf(node)"
            @select="emit('select', node.category.key)"
            @toggle="list.toggle(node.category.key)"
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
              :highlight="list.text.value"
              :picked="child.category.key === props.picked"
              :hidden="hiddenIds"
              :patterns="patterns.get(child.category.key)"
              :drag="dragOf(child)"
              @select="emit('select', child.category.key)"
              @edit="emit('edit', child.category)"
              @delete="emit('delete', child.category)"
              @move="emit('move', child.category)"
            />
            <AddChildRow v-if="!node.category.archived" :columns="span" table @add="emit('addChild', node.category)" />
          </template>
        </template>
      </TableBody>
      <TableBody v-if="list.nothingFound.value">
        <TableRow class="hover:bg-transparent">
          <TableCell :colspan="span" class="py-10 text-center text-sm text-muted-foreground" data-categories-nothing>
            {{ t('categoriesScreen.nothingFound', { text: list.text.value.trim() }) }}
          </TableCell>
        </TableRow>
      </TableBody>
      <TableBody v-else-if="list.archivedCount.value && !list.searching.value">
        <TableRow class="hover:bg-transparent">
          <TableCell :colspan="span" class="p-0">
            <ArchiveRow :count="list.archivedCount.value" :open="list.archiveOn.value" @toggle="list.toggleArchive" />
          </TableCell>
        </TableRow>
      </TableBody>
    </Table>
  </Card>
</template>
