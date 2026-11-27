<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronDown, ChevronUp } from 'lucide-vue-next'

import { type CategoryNode, matchParts, subtitleParts, subtitleText } from '@/entities/category'
import { categoryLabel } from '@/shared/lib/categories'
import { categoryIcon } from '@/shared/lib/category-icons'
import { cn } from '@/shared/lib/utils'
import { ActionMenu } from '@/shared/ui/action-menu'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { RowMenu } from '@/shared/ui/row-menu'
import { TableCell, TableRow } from '@/shared/ui/table'

import { markOf, ruleChips } from '../lib/category-rules'
import { useCategoryActions } from '../model/use-category-actions'

/**
 * One category of the desktop table (board 523587 tree): the icon, the name and its line («обязательная · 5
 * подкатегорий · 3 правила»; the row picks it), a round ⌃/⌄ when it has subcategories, the kind, the mark, its rule texts as chips,
 * and «⋯». A subcategory (`depth` 1) is the smaller, indented row behind a guide line. A row can be
 * dragged onto another category (`drop` marks it as the target).
 */
const props = defineProps<{
  node: CategoryNode
  picked: boolean
  /** Columns the owner hid (`kind`, `mark`, `rules`); the table's «narrow» panel layout hides `kind` the same way. */
  hidden?: readonly string[]
  /** The texts of the rules that lead to it, in the order they run. */
  patterns?: readonly string[]
  depth?: number
  expanded?: boolean
  /** The search text: what it matched in the name is marked. */
  highlight?: string
  /** A dragged row hovers it and may go inside it. */
  dropTarget?: boolean
  /** `draggable` and the drag listeners of the table (`use-category-drag`). */
  drag?: Record<string, unknown>
}>()
const emit = defineEmits<{ select: []; edit: []; delete: []; addChild: []; move: []; toggle: [] }>()
const { t, locale } = useI18n()

const category = computed(() => props.node.category)
const nested = computed(() => (props.depth ?? 0) > 0)
const label = computed(() => categoryLabel(category.value, t))
/** The kind, the mark and the rules have columns of their own: the line says only «в архиве» and «5 подкатегорий». */
const line = computed(() =>
  subtitleText(subtitleParts(props.node).filter((part) => part.key === 'archived' || part.key === 'children'), t, locale.value),
)
const mark = computed(() => markOf(category.value))
const actions = useCategoryActions(category, {
  edit: () => emit('edit'),
  delete: () => emit('delete'),
  addChild: () => emit('addChild'),
  move: () => emit('move'),
})
const chips = computed(() => ruleChips(props.patterns))
const shown = (column: string) => !props.hidden?.includes(column)
const CELL = 'max-w-0 truncate py-2 text-sm'
</script>

<template>
  <!-- The right click (a long press on touch) lists the same actions as «⋯». -->
  <RowMenu :actions="actions" :sheet="{ title: label }">
  <TableRow
    :class="cn('cursor-pointer hover:bg-transparent data-[state=selected]:bg-muted/60 pointer-fine:hover:bg-muted/40',
      nested && 'border-b-0', props.dropTarget && 'bg-muted outline-2 -outline-offset-2 outline-ring')"
    :data-state="props.picked ? 'selected' : undefined"
    :data-category-row="category.key"
    :data-category-depth="props.depth ?? 0"
    v-bind="props.drag"
    @click="emit('select')"
  >
    <TableCell class="max-w-0 p-0 pl-2">
      <div :class="cn('flex items-center', nested && 'ml-6 border-l border-border pl-1')">
        <Button
          variant="ghost"
          size="block"
          :class="cn('min-w-0 flex-1 gap-3 rounded-none px-2 hover:bg-transparent active:bg-transparent', nested ? 'py-1.5' : 'py-2')"
          :aria-pressed="props.picked"
          @click.stop="emit('select')"
        >
          <span
            :class="cn('grid shrink-0 place-items-center rounded-full bg-muted', nested ? 'size-7 text-muted-foreground [&_svg]:size-3.5' : 'size-9 [&_svg]:size-5')"
          >
            <component :is="categoryIcon(category.key, category.parent)" aria-hidden="true" />
          </span>
          <span class="grid min-w-0">
            <span :class="cn('truncate font-medium', nested ? 'text-sm' : 'text-base', category.archived && 'text-muted-foreground')" data-category-name>
              <template v-for="(part, index) in matchParts(label, props.highlight ?? '')" :key="index">
                <mark v-if="part.hit" class="rounded-xs bg-primary/25 font-semibold text-inherit" data-category-hit>{{ part.text }}</mark>
                <template v-else>{{ part.text }}</template>
              </template>
            </span>
            <span v-if="line" class="truncate text-xs text-muted-foreground" data-category-subtitle>{{ line }}</span>
          </span>
        </Button>
        <Button
          v-if="props.node.children.length"
          variant="ghost"
          size="icon-sm"
          class="mr-1 shrink-0 rounded-full bg-muted"
          :aria-expanded="props.expanded"
          :aria-label="props.expanded ? t('categoryTree.collapse') : t('categoryTree.expand')"
          data-category-toggle
          @click.stop="emit('toggle')"
        >
          <component :is="props.expanded ? ChevronUp : ChevronDown" class="size-4" />
        </Button>
      </div>
    </TableCell>
    <TableCell v-if="shown('kind')" :class="[CELL, 'text-muted-foreground']">{{ t(`categoriesScreen.kind.${category.group}`) }}</TableCell>
    <TableCell v-if="shown('mark')" :class="[CELL, !mark && 'text-muted-foreground']">{{ mark ? t(`categoryTree.sub.${mark}`) : '—' }}</TableCell>
    <TableCell v-if="shown('rules')" class="max-w-0 py-2" data-category-rule-chips>
      <span v-if="!chips.shown.length" class="text-sm text-muted-foreground">—</span>
      <span v-else class="flex min-w-0 items-center gap-1">
        <Badge v-for="text in chips.shown" :key="text" variant="neutral" class="min-w-0 max-w-full truncate font-normal">{{ text }}</Badge>
        <span v-if="chips.more" class="shrink-0 text-xs text-muted-foreground">+{{ chips.more }}</span>
      </span>
    </TableCell>
    <TableCell class="w-12 py-2 pr-3" @click.stop>
      <ActionMenu :actions="actions" :label="t('categoriesScreen.actionsOf', { name: label })" :sheet="{ title: label }" data-category-actions />
    </TableCell>
  </TableRow>
  </RowMenu>
</template>
