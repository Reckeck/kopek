<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { categoryKeyLabel } from '@/shared/lib/categories'
import { Button } from '@/shared/ui/button'
import { ButtonRow } from '@/shared/ui/button-row'

import { categoryPlaces } from '../../lib/category-view'
import { useCategoryView } from '../../model/use-category-view'
import type { BudgetPage } from '../../model/use-budget-page'
import BudgetMonthBars from './BudgetMonthBars.vue'

/**
 * What a category row opens: its name and figures, six months with the limit line, where it was spent this month (the
 * category page's places), its subcategories (they add up to the category) and the buttons — operations, the rule and
 * the limit. The same body sits in the desktop panel and in the phone's sheet.
 */
const props = defineProps<{ page: BudgetPage; overview: BudgetOverview; row: BudgetCategory }>()
const { t } = useI18n()
const view = useCategoryView(() => props.row.category_id, props.overview.month)

const name = computed(() => props.page.nameOf(props.row.category_id, props.row.name))
const limit = computed(() => (props.row.limit === null ? null : Number(props.row.limit)))
const values = computed(() => props.row.months.map(Number))
const over = computed(() => (limit.value === null ? 0 : Math.max(0, Number(props.row.spent) - limit.value)))
const overMonths = computed(() => (limit.value === null ? 0 : values.value.filter((value) => value > (limit.value ?? 0)).length))
const places = computed(() => categoryPlaces(view.spends.value, Number(props.row.spent)).slice(0, 5))
const subName = (id: string, fallback: string) => categoryKeyLabel(id, props.page.categories.data.value, t) || fallback
const currency = computed(() => props.overview.currency)
</script>

<template>
  <div class="grid min-w-0 gap-3 p-4 pr-14 md:pr-14" data-category-detail :data-category-id="props.row.category_id">
    <h2 class="text-lg font-medium" data-category-detail-name>{{ name }}</h2>
    <p class="-mt-2 text-sm text-muted-foreground">
      <template v-if="limit !== null">
        <i18n-t keypath="budgetPage.cat.of" tag="span">
          <template #spent><Money :amount="props.row.spent" :currency="currency" :decimals="0" /></template>
          <template #limit><Money :amount="limit" :currency="currency" :decimals="0" /></template>
        </i18n-t>
        <i18n-t v-if="over > 0" keypath="budgetPage.cat.over" tag="span" class="text-destructive">
          <template #amount><Money :amount="over" :currency="currency" :decimals="0" /></template>
        </i18n-t>
      </template>
      <Money v-else :amount="props.row.spent" :currency="currency" :decimals="0" />
      ·
      <i18n-t keypath="budgetPage.cat.toMonthEnd" tag="span">
        <template #amount><Money :amount="props.row.forecast" :currency="currency" :decimals="0" /></template>
      </i18n-t>
    </p>
    <BudgetMonthBars :months="props.overview.structure.map((entry) => entry.month)" :values="values" :spent="Number(props.row.spent)" :limit="limit" />
    <p v-if="limit !== null && overMonths" class="text-xs text-muted-foreground">{{ t('budgetPage.cat.overMonths', { count: overMonths, total: values.length }) }}</p>
    <section v-if="places.length" class="grid gap-1" data-category-places>
      <h3 class="text-sm font-medium">{{ t('budgetPage.cat.where') }}</h3>
      <div v-for="place in places" :key="place.label" class="flex items-baseline justify-between gap-3 text-sm">
        <span class="min-w-0 truncate text-muted-foreground">{{ place.label }} · {{ t('budgetPage.cat.times', { count: place.count }) }}</span>
        <Money :amount="place.amount" :currency="currency" :decimals="0" />
      </div>
    </section>
    <section v-if="props.row.subcategories.length" class="grid gap-1" data-category-subs>
      <h3 class="text-sm font-medium">{{ t('budgetPage.cat.subs') }}</h3>
      <div v-for="sub in props.row.subcategories" :key="sub.id" class="flex items-baseline justify-between gap-3 text-sm">
        <span class="min-w-0 truncate text-muted-foreground">{{ subName(sub.id, sub.name) }}</span>
        <Money :amount="sub.spent" :currency="currency" :decimals="0" />
      </div>
    </section>
    <ButtonRow class="mt-1 gap-2" data-category-actions>
      <Button variant="outline" class="h-11" data-category-operations @click="props.page.operationsOf(props.row.category_id)">{{ t('budgetPage.cat.operations') }}</Button>
      <Button variant="outline" class="h-11" data-category-rule @click="props.page.ruleOf(props.row.category_id)">{{ t('budgetPage.cat.rule') }}</Button>
      <Button class="h-11" data-category-limit @click="props.page.sheets.show('limits', props.row.category_id)">{{ t('budgetPage.cat.limit') }}</Button>
    </ButtonRow>
  </div>
</template>
