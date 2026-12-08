<script setup lang="ts">
import { LayoutGrid } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { useCategories } from '@/shared/api/queries'
import { categoryIcon } from '@/shared/lib/category-icons'
import { categoryKeyLabel, categoryOptions } from '@/shared/lib/categories'
import { Button } from '@/shared/ui/button'
import { interactiveVariants } from '@/shared/ui/interactive'
import { PickerSheet } from '@/shared/ui/picker-sheet'
import { PickerAllRow } from '@/shared/ui/picker-all-row'

import { FilterRow } from '../filter-row'

/**
 * «Категории» of the filter: every live category as a row with its icon, the same sheet as the
 * operation's category picker (board 532506); «Все» clears it. `""` (without a category) is the switch below.
 * `chip`: the trigger is a round chip like the period and the wallet beside it (the operations feed's filter row).
 */
const props = defineProps<{ chip?: boolean }>()
const category = defineModel<string | null>({ required: true })
const { t } = useI18n()
const open = ref(false)
const search = ref('')
const categories = useCategories()

const options = computed(() => categoryOptions(categories.data.value, t).map((option) => ({ ...option, icon: categoryIcon(option.value) })))
const found = computed(() => {
  const needle = search.value.trim().toLowerCase()
  return needle ? options.value.filter((option) => option.label.toLowerCase().includes(needle)) : options.value
})
const value = computed(() => {
  if (category.value === null) return t('filter.all')
  if (category.value === '') return t('filter.withoutCategory')
  return categoryKeyLabel(category.value, categories.data.value, t)
})

function pick(key: string | null) {
  category.value = key
  open.value = false
}
</script>

<template>
  <PickerSheet v-model:open="open" v-model:search="search" overlay="tx-filter-category" :title="t('filter.categories')" :search-label="t('quickAdd.searchCategory')">
    <template #trigger>
      <Button
        v-if="props.chip"
        variant="bare"
        size="sm"
        :class="[interactiveVariants({ kind: 'card' }), 'min-w-0 text-sm gap-1.5 rounded-full border border-border bg-card px-3 font-medium']"
        data-filter-category
      >
        <LayoutGrid class="size-5 shrink-0 text-muted-foreground" />
        <span class="min-w-0 truncate">{{ category === null ? t('filter.categories') : value }}</span>
      </Button>
      <FilterRow v-else :label="t('filter.categories')" :value="value" data-filter-category />
    </template>
    <PickerAllRow :label="t('filter.all')" :active="category === null" :icon="LayoutGrid" @pick="pick(null)" />
    <p v-if="found.length === 0" class="py-6 text-center text-sm text-muted-foreground">{{ t('quickAdd.noCategory') }}</p>
    <Button
      v-for="option in found"
      :key="option.value"
      type="button"
      variant="ghost"
      class="h-auto w-full justify-start gap-3 px-1 py-2 text-left text-base font-medium"
      :class="option.value === category && 'bg-accent'"
      :aria-pressed="option.value === category"
      @click="pick(option.value)"
    >
      <span class="grid size-10 shrink-0 place-items-center rounded-full bg-muted [&_svg]:size-5">
        <component :is="option.icon" aria-hidden="true" />
      </span>
      {{ option.label }}
    </Button>
  </PickerSheet>
</template>
