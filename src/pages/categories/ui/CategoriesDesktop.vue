<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { SectionState } from '@/shared/ui/section-state'

import type { useCategoriesScreen } from '../model/use-categories-screen'
import CategoriesTable from './CategoriesTable.vue'
import CategoriesTabs from './CategoriesTabs.vue'
import CategoryDetails from './CategoryDetails.vue'
import RuleDetails from './RuleDetails.vue'
import RulesTable from './RulesTable.vue'
import SidePanel from './SidePanel.vue'

/**
 * «Категории и правила» of a desktop (owner, 27.11, over boards 994844 / 523587): the switch, then one table over the
 * whole width — every category, or every rule — and, once a row is picked, its panel on the right while the table
 * narrows. «×», Esc and Back close the panel.
 */
const props = defineProps<{ screen: ReturnType<typeof useCategoriesScreen> }>()
const { t } = useI18n()
const screen = props.screen
function retry() {
  void screen.categories.refetch()
  void screen.rules.refetch()
}
const open = computed(() => (screen.tab.value === 'categories' ? screen.shownNode.value !== null : screen.shownRule.value !== null))
</script>

<template>
  <div class="grid gap-6" data-categories-screen>
    <div class="w-full max-w-[34.75rem]"><CategoriesTabs v-model="screen.tab.value" /></div>
    <p v-if="screen.tab.value === 'rules'" class="-mt-2 text-sm text-muted-foreground">{{ t('categoriesScreen.rule.tabLead') }}</p>
    <div :class="['grid items-start gap-6', open ? 'grid-cols-[minmax(0,1fr)_minmax(0,25rem)]' : 'grid-cols-1']">
      <SectionState
        :loading="screen.categories.isPending.value || screen.rules.isPending.value"
        :error="screen.categories.error.value ?? screen.rules.error.value"
        skeleton="table"
        :rows="8"
        @retry="retry"
      >
        <CategoriesTable
          v-if="screen.tab.value === 'categories'"
          :spend="screen.spend.value"
          :income="screen.income.value"
          :picked="screen.shownNode.value?.category.key ?? null"
          :narrow="open"
          @select="(key) => screen.show({ category: key })"
          @add="screen.add"
          @add-child="screen.addChild"
          @move="screen.askMove"
          @edit="screen.edit"
          @delete="screen.askDelete"
        />
        <RulesTable
          v-else
          :rules="screen.ruleList.value"
          :ids="screen.ruleIds.value"
          :categories="screen.categories.data.value"
          :picked="screen.shownRule.value?.id ?? null"
          @select="(id) => screen.show({ rule: id })"
          @add="screen.editRule(null)"
          @edit="(rule) => screen.editRule(rule)"
        />
      </SectionState>
      <SidePanel v-if="open" @close="screen.closePanel">
        <CategoryDetails
          v-if="screen.tab.value === 'categories' && screen.shownNode.value"
          :node="screen.shownNode.value"
          :rules="screen.ruleList.value"
          @edit="screen.edit(screen.shownNode.value.category)"
          @delete="screen.askDelete(screen.shownNode.value.category)"
          @add-child="screen.addChild(screen.shownNode.value.category)"
          @move="screen.askMove(screen.shownNode.value.category)"
          @open="(key) => screen.show({ category: key })"
          @rule="(rule) => screen.editRule(rule, screen.shownNode.value?.category.key)"
        />
        <RuleDetails
          v-else-if="screen.shownRule.value"
          :rule="screen.shownRule.value"
          :ids="screen.ruleIds.value"
          :categories="screen.categories.data.value"
          @edit="screen.shownRule.value && screen.editRule(screen.shownRule.value)"
        />
      </SidePanel>
    </div>
  </div>
</template>
