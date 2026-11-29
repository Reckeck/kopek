<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { type CategoryChoice, CategorySelect } from '@/entities/category'
import { useCategories } from '@/shared/api/queries'
import { categoryLabel, categoryOptions } from '@/shared/lib/categories'

import { BUDGET_CATEGORY_GROUPS } from '../budget-edit.constants'

/**
 * The category a limit watches: live categories of the spending groups, a subcategory right under its parent
 * («Продукты › Вода»), plus an archived one already picked. The project's own picker (rule 14), one category.
 */
const category = defineModel<string>({ required: true })
defineProps<{ invalid?: boolean }>()
const { t } = useI18n()
const categories = useCategories()

const options = computed<CategoryChoice[]>(() => {
  const live: CategoryChoice[] = categoryOptions(categories.data.value, t, BUDGET_CATEGORY_GROUPS)
  const archived = (categories.data.value ?? []).find((entry) => entry.archived && entry.key === category.value)
  if (!archived || !BUDGET_CATEGORY_GROUPS.some((group) => group === archived.group)) return live
  return [...live, { value: archived.key, label: categoryLabel(archived, t), group: archived.group }]
})
</script>

<template>
  <CategorySelect id="budget-category" v-model="category" :options="options" :invalid="invalid" />
</template>
