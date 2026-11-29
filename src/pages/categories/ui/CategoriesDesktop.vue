<script setup lang="ts">
import { computed } from 'vue'

import { DetailPanel } from '@/shared/ui/detail-panel'
import { PageColumn } from '@/shared/ui/page-container'
import { SectionState } from '@/shared/ui/section-state'

import type { useCategoriesScreen } from '../model/use-categories-screen'
import CategoriesToolbar from './CategoriesToolbar.vue'
import CategoriesTable from './CategoriesTable.vue'
import CategoryDetails from './CategoryDetails.vue'

/**
 * «Категории» of a desktop (owner, 27.11, 28.11 over boards 994844 / 523587): one reading column — one table of every
 * category with its rule texts as a column — and, once a row is picked, its sticky panel on the right from the top
 * (Q26, Q32) while the column narrows; the category's rules are edited in that panel (Q47). «×», Esc and Back close it.
 */
const props = defineProps<{ screen: ReturnType<typeof useCategoriesScreen> }>()
const screen = props.screen
function retry() {
  void screen.categories.refetch()
  void screen.rules.refetch()
}
const open = computed(() => screen.shownNode.value !== null)
</script>

<template>
  <PageColumn data-categories-screen>
    <SectionState
      :loading="screen.categories.isPending.value || screen.rules.isPending.value"
      :error="screen.categories.error.value ?? screen.rules.error.value"
      skeleton="table"
      :rows="8"
      @retry="retry"
    >
      <CategoriesToolbar v-model="screen.view.text.value" :all-open="screen.view.allOpen.value" />
      <CategoriesTable
        :list="screen.view"
        :rules="screen.ruleList.value"
        :picked="screen.shownNode.value?.category.key ?? null"
        :narrow="open"
        @select="(key) => screen.show({ category: key })"
        @add="screen.add"
        @add-child="screen.addChild"
        @move="screen.askMove"
        @edit="screen.edit"
        @delete="screen.askDelete"
      />
    </SectionState>
    <template #panel>
      <DetailPanel v-if="open" from="md" :content-key="screen.shownNode.value?.category.key" class="p-6" data-categories-panel @close="screen.closePanel">
        <CategoryDetails
          v-if="screen.shownNode.value"
          :node="screen.shownNode.value"
          :rules="screen.ruleList.value"
          :ids="screen.ruleIds.value"
          @edit="screen.edit(screen.shownNode.value.category)"
          @delete="screen.askDelete(screen.shownNode.value.category)"
          @add-child="screen.addChild(screen.shownNode.value.category)"
          @move="screen.askMove(screen.shownNode.value.category)"
          @open="(key) => screen.show({ category: key })"
          @rule="(rule) => screen.editRule(rule, screen.shownNode.value?.category.key)"
        />
      </DetailPanel>
    </template>
  </PageColumn>
</template>
