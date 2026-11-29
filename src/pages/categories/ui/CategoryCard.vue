<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { type CategoryNode, CategoryTree, type CategoryTreeLook } from '@/entities/category'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'

import AddChildRow from './AddChildRow.vue'
import CardHead from './CardHead.vue'

/**
 * «Траты» or «Доходы» of a phone (board 528789): the head with «Добавить ›» and the categories — a row opens the category
 * as a sheet with its actions; an open parent ends its subcategories with «Добавить подкатегорию». Spending rows are the tree's; income rows are list rows with a rule under each.
 */
const props = defineProps<{ title: string; nodes: CategoryNode[]; look: CategoryTreeLook; highlight?: string; hidden?: boolean; loading: boolean; error: unknown }>()
const expanded = defineModel<Set<string>>('expanded', { default: () => new Set<string>() })
const emit = defineEmits<{ add: []; open: [node: CategoryNode]; addChild: [parent: Category]; retry: [] }>()
const { t } = useI18n()
</script>

<template>
  <Card v-if="!props.hidden" flush>
    <CardHead :title="props.title" data-category-add @add="emit('add')" />
    <SectionState
      :loading="props.loading"
      :error="props.error"
      :empty="props.nodes.length === 0"
      :empty-title="t('categoriesScreen.empty')"
      skeleton="list"
      :rows="4"
      compact
      @retry="emit('retry')"
    >
      <CategoryTree v-model:expanded="expanded" :nodes="props.nodes" :look="props.look" :highlight="props.highlight" @open="(node) => emit('open', node)">
        <template #add-child="{ node }">
          <AddChildRow v-if="!node.category.archived" @add="emit('addChild', node.category)" />
        </template>
      </CategoryTree>
    </SectionState>
  </Card>
</template>
