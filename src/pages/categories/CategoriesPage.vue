<script setup lang="ts">
import { computed } from 'vue'

import { LimitEditor } from '@/features/budget-edit'
import { CategoryDeleteDialog, CategoryEditDialog, CategoryMoveDialog } from '@/features/category-edit'
import { RuleEditDialog } from '@/features/categorization-rule-edit'
import { useIsPhone } from '@/shared/lib/phone'

import { rulesOf, rulesValue } from './lib/categories-tab'
import { useCategoriesScreen } from './model/use-categories-screen'
import { useCategoryLimit } from './model/use-category-limit'
import CategoriesDesktop from './ui/CategoriesDesktop.vue'
import CategoriesPhone from './ui/CategoriesPhone.vue'

/**
 * «Категории и правила» (boards 528789 phone, 994844 desktop; the desktop as one table with a panel, owner 27.11):
 * reached from Settings › «Категории», part of the Budget section. Both layouts share the dialogs: the category's
 * editor (boards 525360 / 1000421), the delete question and a rule's editor.
 */
const isPhone = useIsPhone()
const screen = useCategoriesScreen()

const pickedRules = computed(() => (screen.picked.value ? rulesValue(screen.ruleList.value, screen.picked.value.key) : ''))
const pickedRuleCount = computed(() => screen.ruleList.value.filter((rule) => rule.category === screen.picked.value?.key).length)
const limit = useCategoryLimit(screen.picked, screen.editOpen)
/**
 * The editor's «Правила» row: a subcategory goes to a rule of its own (the first one, or a new one for it, over the
 * editor); a top-level category to the rules tab.
 */
function openRules() {
  const category = screen.picked.value
  if (!category?.parent) return screen.openRules()
  screen.editRule(rulesOf(screen.ruleList.value, category.key)[0] ?? null, category.key)
}
function deleted(key: string) {
  if (screen.shownNode.value?.category.key === key) screen.closePanel()
}
</script>

<template>
  <CategoriesPhone v-if="isPhone" :screen="screen" />
  <CategoriesDesktop v-else :screen="screen" />
  <CategoryEditDialog
    v-model:open="screen.editOpen.value"
    :category="screen.picked.value"
    :group="screen.newGroup.value"
    :parent="screen.newParent.value"
    :rules="pickedRules"
    :limit="limit.own.value"
    @rules="openRules"
    @limit="limit.open.value = true"
  />
  <LimitEditor v-model:open="limit.open.value" :budget="limit.own.value" :category="screen.picked.value?.key" />
  <RuleEditDialog
    v-model:open="screen.ruleOpen.value"
    :rule="screen.pickedRule.value"
    :category="screen.ruleCategory.value"
    :ids="screen.ruleIds.value"
  />
  <CategoryDeleteDialog
    v-model:open="screen.deleteOpen.value"
    :category="screen.picked.value"
    :rule-count="pickedRuleCount"
    @deleted="deleted"
  />
  <CategoryMoveDialog v-model:open="screen.moveOpen.value" :category="screen.picked.value" :rule-count="pickedRuleCount" />
</template>
