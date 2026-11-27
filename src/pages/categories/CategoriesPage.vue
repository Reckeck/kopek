<script setup lang="ts">
import { computed } from 'vue'

import { CategoryDeleteDialog, CategoryEditDialog } from '@/features/category-edit'
import { RuleEditDialog } from '@/features/categorization-rule-edit'
import { useIsPhone } from '@/shared/lib/phone'

import { rulesValue } from './lib/categories-tab'
import { useCategoriesScreen } from './model/use-categories-screen'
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
    :rules="pickedRules"
    @rules="screen.openRules"
  />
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
</template>
