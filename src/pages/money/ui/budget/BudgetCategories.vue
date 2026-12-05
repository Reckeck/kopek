<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { ChevronDown } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { TEXT_LINK_UNDERLINE } from '@/shared/ui/interactive'
import { RouterLink } from 'vue-router'

import { splitIdle } from '../../lib/budget-page'
import type { BudgetPage } from '../../model/use-budget-page'
import BudgetBlock from './BudgetBlock.vue'
import BudgetCategoryRow from './BudgetCategoryRow.vue'
import { CATEGORY_COLUMNS } from './category-columns'

/**
 * «Категории»: the flexible spending of the month as a table for analysis. A row picks the category (its panel on a
 * desktop, a sheet on a phone). The fixed costs are not here: the note under the table sends to the regular payments.
 */
const props = defineProps<{ page: BudgetPage; overview: BudgetOverview }>()
const { t } = useI18n()
const HEADS = ['name', 'spent', 'usual', 'months', 'forecast'] as const

const rows = computed(() => props.overview.categories)
const groups = computed(() => splitIdle(rows.value))
const idleOpen = ref(false)
const shown = computed(() => (idleOpen.value ? [...groups.value.active, ...groups.value.idle] : groups.value.active))
const pace = computed(() => {
  const total = props.overview.days.length
  const lived = props.overview.burn.length
  return total && lived && lived < total ? (lived / total) * 100 : undefined
})
const toggle = (id: string) => (props.page.selected.value = props.page.selected.value === id ? null : id)
</script>

<template>
  <BudgetBlock :title="t('budgetPage.cat.title')" :hint="t('budgetPage.cat.hint')" data-budget-categories data-tour="budget-categories">
    <div :class="['hidden gap-x-4 px-1 text-xs text-muted-foreground md:grid', CATEGORY_COLUMNS]">
      <span v-for="column in HEADS" :key="column" :class="column === 'forecast' && 'text-right'">{{ t(`budgetPage.cat.${column}`) }}</span>
    </div>
    <ul class="-mt-1 divide-y divide-border">
      <BudgetCategoryRow
        v-for="row in shown"
        :key="row.category_id || row.name"
        :row="row"
        :name="props.page.nameOf(row.category_id, row.name)"
        :currency="props.overview.currency"
        :pace="pace"
        :selected="props.page.selected.value === row.category_id && row.category_id !== ''"
        @pick="toggle(row.category_id)"
        @limit="props.page.sheets.show('limits', row.category_id)"
      />
      <li v-if="groups.idle.length" class="px-1 py-2">
        <Button variant="ghost" size="sm" class="-ml-2 gap-1.5 text-muted-foreground" :aria-expanded="idleOpen" data-categories-idle @click="idleOpen = !idleOpen">
          <ChevronDown class="size-4 transition-transform" :class="idleOpen && 'rotate-180'" />
          {{ t('budgetPage.cat.idle', { count: groups.idle.length }) }}
        </Button>
      </li>
    </ul>
    <p v-if="!rows.length" class="text-sm text-muted-foreground">{{ t('budgetPage.cat.none') }}</p>
    <p class="text-xs text-muted-foreground">
      {{ t('budgetPage.cat.fixedNote') }}
      <RouterLink :to="{ name: 'money-regular' }" :class="TEXT_LINK_UNDERLINE" data-categories-regular>{{ t('budgetPage.cat.fixedLink') }}</RouterLink>
    </p>
  </BudgetBlock>
</template>
