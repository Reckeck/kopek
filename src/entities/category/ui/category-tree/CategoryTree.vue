<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { categoryLabel } from '@/shared/lib/categories'
import { categoryIcon } from '@/shared/lib/category-icons'

import { subtitleParts, type CategoryNode } from '../../lib/category-tree'
import { subtitleText } from '../../lib/category-subtitle'
import type { CategoryTreeLook } from './category-tree.types'
import CategoryTreeRow from './CategoryTreeRow.vue'

/**
 * A card's categories as a tree (board 528789): each root row, and under an expanded one its subcategories on an
 * indented level with a line on the left, closed by the caller's `#add-child` («Добавить подкатегорию»).
 */
const props = withDefaults(defineProps<{ nodes: CategoryNode[]; look?: CategoryTreeLook; highlight?: string }>(), { look: 'tree' })
/** The open parents; the caller may own them (to open or close all), else the tree keeps its own. */
const expanded = defineModel<Set<string>>('expanded', { default: () => new Set<string>() })
const emit = defineEmits<{ open: [node: CategoryNode] }>()
defineSlots<{ actions?(scope: { node: CategoryNode }): unknown; 'add-child'?(scope: { node: CategoryNode }): unknown }>()
const { t, locale } = useI18n()

function toggle(key: string) {
  const next = new Set(expanded.value)
  if (!next.delete(key)) next.add(key)
  expanded.value = next
}
const label = (node: CategoryNode) => categoryLabel(node.category, t)
const subtitle = (node: CategoryNode) => subtitleText(subtitleParts(node), t, locale.value)
</script>

<template>
  <div class="grid" :class="props.look === 'tree' && 'px-2 pb-2'" data-category-tree>
    <template v-for="node in props.nodes" :key="node.category.key">
      <CategoryTreeRow
        :label="label(node)"
        :subtitle="subtitle(node)"
        :icon="categoryIcon(node.category.key)"
        :look="props.look"
        :muted="node.category.archived"
        :highlight="props.highlight"
        :expandable="node.children.length > 0"
        :expanded="expanded.has(node.category.key)"
        @open="emit('open', node)"
        @toggle="toggle(node.category.key)"
      >
        <template #actions><slot name="actions" :node="node" /></template>
      </CategoryTreeRow>
      <div v-if="node.children.length && expanded.has(node.category.key)" class="ml-6 grid border-l border-border pl-1" data-category-children>
        <CategoryTreeRow
          v-for="child in node.children"
          :key="child.category.key"
          :label="label(child)"
          :subtitle="subtitle(child)"
          :icon="categoryIcon(child.category.key, child.category.parent)"
          :depth="1"
          :highlight="props.highlight"
          :muted="child.category.archived"
          @open="emit('open', child)"
        >
          <template #actions><slot name="actions" :node="child" /></template>
        </CategoryTreeRow>
        <slot name="add-child" :node="node" />
      </div>
    </template>
  </div>
</template>
