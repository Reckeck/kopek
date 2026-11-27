<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { subtitleParts, subtitleText } from '@/entities/category'
import { categoryLabel } from '@/shared/lib/categories'
import { Dialog } from '@/shared/ui/dialog'

import type { useCategoriesScreen } from '../model/use-categories-screen'
import CategoryCard from './CategoryCard.vue'
import CategoryDetails from './CategoryDetails.vue'

/**
 * «Категории» of a phone (board 528789): «Траты» and «Доходы» as cards; a category row opens the category as a sheet
 * (`?category=`, so Back closes it) — its rules are edited there (Q47).
 */
const props = defineProps<{ screen: ReturnType<typeof useCategoriesScreen> }>()
const { t, locale } = useI18n()
const screen = props.screen
const node = computed(() => screen.shownNode.value)
const sheetOpen = computed({ get: () => node.value !== null, set: (value) => !value && screen.closePanel() })
const title = computed(() => (node.value ? categoryLabel(node.value.category, t) : ''))
const line = computed(() => (node.value ? subtitleText(subtitleParts(node.value), t, locale.value) : ''))
/** The category cards wait for the categories only; the rule counts in their subtitles come when the rules do. */
const loading = computed(() => screen.categories.isPending.value)
const retry = () => {
  void screen.categories.refetch()
  void screen.rules.refetch()
}
</script>

<template>
  <div class="grid gap-4" data-categories-screen>
    <CategoryCard
      :title="t('categoriesScreen.spend')"
      :nodes="screen.spend.value"
      look="tree"
      :loading="loading"
      :error="screen.categories.error.value"
      data-tour="categories-spend"
      @add="screen.add('daily')"
      @add-child="screen.addChild"
      @open="(picked) => screen.show({ category: picked.category.key })"
      @retry="retry"
    />
    <CategoryCard
      :title="t('categoriesScreen.income')"
      :nodes="screen.income.value"
      look="list"
      :loading="loading"
      :error="screen.categories.error.value"
      @add="screen.add('income')"
      @add-child="screen.addChild"
      @open="(picked) => screen.show({ category: picked.category.key })"
      @retry="retry"
    />
    <Dialog v-model:open="sheetOpen" :title="title" :description="line || undefined" size="sheet" plain overlay="category-details">
      <CategoryDetails
        v-if="node"
        :node="node"
        :rules="screen.ruleList.value"
        :ids="screen.ruleIds.value"
        bare
        @edit="screen.edit(node.category)"
        @delete="screen.askDelete(node.category)"
        @add-child="screen.addChild(node.category)"
        @move="screen.askMove(node.category)"
        @open="(key) => screen.show({ category: key })"
        @rule="(rule) => screen.editRule(rule, node?.category.key)"
      />
    </Dialog>
  </div>
</template>
