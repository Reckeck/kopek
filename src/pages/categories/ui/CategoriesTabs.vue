<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { TabsList, TabsRoot, TabsTrigger } from 'reka-ui'

import { SEGMENT_CLASS, SEGMENT_LIST_CLASS } from '@/shared/ui/tabs'

import { CATEGORIES_TABS, type CategoriesTab } from '../lib/categories-tab'

/** «Категории / Правила» (board 528789 «Segmented control»): two equal segments over the whole column. */
const tab = defineModel<CategoriesTab>({ required: true })
const { t } = useI18n()
</script>

<template>
  <TabsRoot :model-value="tab" @update:model-value="(value) => (tab = value as CategoriesTab)">
    <TabsList :class="SEGMENT_LIST_CLASS" :aria-label="t('categoriesScreen.title')" data-categories-tabs data-tour="categories-tabs">
      <TabsTrigger v-for="item in CATEGORIES_TABS" :key="item" :value="item" :class="SEGMENT_CLASS" :data-categories-tab="item">
        {{ t(`categoriesScreen.tab.${item}`) }}
      </TabsTrigger>
    </TabsList>
  </TabsRoot>
</template>
