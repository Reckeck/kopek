<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ChevronsDownUp, ChevronsUpDown } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { PickerSearch } from '@/shared/ui/picker-search'

/**
 * The line over the categories (Q46): the search over categories and subcategories (`?q=`) and, on a phone, «expand all
 * / collapse all» (a desktop has it in the table's head).
 */
const props = defineProps<{ allOpen: boolean; toggle?: boolean }>()
const text = defineModel<string>({ default: '' })
const emit = defineEmits<{ toggleAll: [] }>()
const { t } = useI18n()
</script>

<template>
  <div class="flex items-center gap-2" data-categories-toolbar data-tour="categories-search">
    <PickerSearch v-model="text" :label="t('categoriesScreen.search')" class="min-w-0 flex-1" />
    <Button
      v-if="props.toggle"
      variant="ghost"
      size="icon"
      :aria-label="t(props.allOpen ? 'categoriesScreen.collapseAll' : 'categoriesScreen.expandAll')"
      data-categories-toggle-all
      @click="emit('toggleAll')"
    >
      <component :is="props.allOpen ? ChevronsDownUp : ChevronsUpDown" class="size-4" />
    </Button>
  </div>
</template>
