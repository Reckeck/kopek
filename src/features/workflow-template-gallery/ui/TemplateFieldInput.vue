<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'

import { CurrencyPicker } from '@/entities/currency'
import { StoreNodeSelect } from '@/entities/store'
import { call } from '@/shared/api/ipc'
import { useCategories, useStoreTree } from '@/shared/api/queries'
import { CategorySelect } from '@/features/category-select'
import { categoryOptions } from '@/shared/lib/categories'
import { formatMoney } from '@/shared/lib/format'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { AmountInput } from '@/shared/ui/amount-input'
import { OptionPicker } from '@/shared/ui/option-picker'

/** One field of a template form, drawn with the app's own picker for its kind. */
const props = defineProps<{ field: TemplateField; templateId: string; id: string; invalid?: boolean }>()
const model = defineModel<string>({ required: true })
const { t } = useI18n()

const tree = useStoreTree()
const nodes = computed(() => flattenStoreTree(tree.data.value ?? []).filter((node) => !node.store.archived))
const budgets = useQuery({
  queryKey: ['budgets'],
  queryFn: () => call<Budget[]>('list_budgets'),
  enabled: computed(() => props.field.kind === 'budget'),
})
/** Income for `Pay yourself first`, spending for the watchers. */
const groups = computed<CategoryGroup[]>(() =>
  props.templateId === 'pay_yourself_first' ? ['income'] : ['fixed', 'daily'],
)
const categories = useCategories()
const categoryChoices = computed(() => categoryOptions(categories.data.value, t, groups.value))
/** The field's own name heads its picker's panel. */
const title = computed(() => t(`workflowTemplates.${props.templateId}.field.${props.field.key}`))
// money: plain — a picker's option is one line of text
const budgetLabel = (budget: Budget) =>
  `${t(`budget.periodKind.${budget.period}`)} · ${formatMoney(budget.limit, { currency: budget.currency })}`
const budgetChoices = computed(() => (budgets.data.value ?? []).map((budget) => ({ value: budget.id, label: budgetLabel(budget) })))
const weekdays = computed(() => [0, 1, 2, 3, 4, 5, 6].map((day) => ({ value: String(day), label: t(`schedule.weekday.${day}`) })))
const days = Array.from({ length: 28 }, (_, index) => ({ value: String(index + 1), label: String(index + 1) }))
</script>

<template>
  <StoreNodeSelect
    v-if="props.field.kind === 'store'"
    :id="props.id"
    v-model="model"
    :nodes="nodes"
    :placeholder="t('workflowTemplates.pickStore')"
    :invalid="props.invalid"
  />
  <CategorySelect v-else-if="props.field.kind === 'category'" :id="props.id" v-model="model" :options="categoryChoices" :invalid="props.invalid" />
  <CurrencyPicker v-else-if="props.field.kind === 'currency'" :id="props.id" v-model="model" />
  <OptionPicker
    v-else-if="props.field.kind === 'budget'"
    :id="props.id"
    v-model="model"
    :options="budgetChoices"
    :title="title"
    :placeholder="t('workflowTemplates.pickBudget')"
    :invalid="props.invalid"
  />
  <OptionPicker v-else-if="props.field.kind === 'weekday'" :id="props.id" v-model="model" :options="weekdays" :title="title" />
  <OptionPicker v-else-if="props.field.kind === 'day'" :id="props.id" v-model="model" :options="days" :title="title" />
  <AmountInput v-else :id="props.id" v-model="model" />
</template>
