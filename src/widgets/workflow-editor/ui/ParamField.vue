<script setup lang="ts">
import { computed, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'

import { AssetInput } from '@/entities/asset'
import { useDataSources } from '@/entities/data-source'
import { CurrencyPicker } from '@/entities/currency'
import { StoreNodeSelect } from '@/entities/store'
import { Input } from '@/shared/ui/input'
import { TimeInput } from '@/shared/ui/time-input'
import { Label } from '@/shared/ui/label'
import { OptionPicker, type PickerOption } from '@/shared/ui/option-picker'
import { Switch } from '@/shared/ui/switch'
import { Textarea } from '@/shared/ui/textarea'
import { call } from '@/shared/api/ipc'
import { WEEKDAYS } from '@/shared/lib/planning'
import { WORKFLOW_KEYS, localized } from '@/shared/lib/workflow'
import { DateTimePicker } from '@/shared/ui/date-time-picker'

import TargetsField from './TargetsField.vue'
import { useCategories, useStoreTree } from '@/shared/api/queries'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { CATEGORY_GROUPS, categoryOptions } from '@/shared/lib/categories'
import { formatMoney } from '@/shared/lib/format'
import { CategorySelect } from '@/features/category-select'

/** One field of a node, edited by the control its kind asks for. */
/** `error`: the check's word on this very field (an empty required one), shown under it. */
const props = defineProps<{ param: ParamDef; value: unknown; params: Record<string, unknown>; error?: string | null }>()
const emit = defineEmits<{ update: [value: unknown] }>()

const { t, locale } = useI18n()
const id = useId()
const kind = computed(() => props.param.kind.kind)
const current = computed(() => props.value ?? props.param.default)
const text = computed(() => (current.value === null || current.value === undefined ? '' : String(current.value)))

const tree = useStoreTree(computed(() => kind.value === 'store' || kind.value === 'account'))
/** Every live wallet, sub-accounts too. */
const stores = computed(() => flattenStoreTree(tree.data.value ?? []).filter((node) => !node.store.archived))
const budgets = useQuery({
  queryKey: ['budgets'],
  queryFn: () => call<Budget[]>('list_budgets'),
  enabled: computed(() => kind.value === 'budget'),
})
const workflows = useQuery({
  queryKey: WORKFLOW_KEYS.list,
  queryFn: () => call<Workflow[]>('list_workflows'),
  enabled: computed(() => kind.value === 'workflow'),
})
/** Only workflows that can be called: they start with `Call from another scheme`. */
const callable = computed(() =>
  (workflows.data.value ?? []).filter((workflow) => workflow.graph.includes('"trigger.called"')),
)
const goals = useQuery({
  queryKey: ['goals'],
  queryFn: () => call<Goal[]>('list_goals'),
  enabled: computed(() => kind.value === 'goal'),
})

const sources = useDataSources(computed(() => kind.value === 'source'))

const storeId = computed(() => {
  const raw = current.value as { store?: string } | string | null
  if (!raw) return ''
  return typeof raw === 'string' ? raw : (raw.store ?? '')
})
const categories = useCategories()
const categoryChoices = computed(() => categoryOptions(categories.data.value, t, CATEGORY_GROUPS))

const title = computed(() => localized(props.param.label, locale.value))
/** «Не задано» first: an optional reference can be cleared. */
const optional = (options: PickerOption[]) => [{ value: '', label: t('workflow.field.notSet') }, ...options]
// money: plain — a picker's option is one line of text
const budgetLabel = (budget: Budget) =>
  `${t(`budget.periodKind.${budget.period}`)} · ${formatMoney(budget.limit, { currency: budget.currency })}`
const choices = computed<PickerOption[]>(() => {
  if (props.param.kind.kind === 'select') {
    return props.param.kind.options.map(([value, label]) => ({ value, label: localized(label, locale.value) }))
  }
  if (kind.value === 'weekday') return WEEKDAYS.map((day) => ({ value: String(day), label: t(`schedule.weekday.${day}`) }))
  if (kind.value === 'budget') return optional((budgets.data.value ?? []).map((budget) => ({ value: budget.id, label: budgetLabel(budget) })))
  if (kind.value === 'goal') return optional((goals.data.value ?? []).map((goal) => ({ value: goal.id, label: goal.name })))
  if (kind.value === 'source') return optional((sources.data.value ?? []).map((view) => ({ value: view.source.id, label: view.source.name })))
  if (kind.value === 'workflow') return optional(callable.value.map((workflow) => ({ value: workflow.id, label: workflow.name })))
  return []
})
</script>

<template>
  <div class="grid grid-cols-[minmax(0,1fr)] gap-1.5 [&>*]:min-w-0" :data-param="props.param.name" :data-invalid="props.error ? '' : undefined">
    <div v-if="kind === 'bool'" class="flex items-center justify-between gap-2">
      <Label :for="id" class="min-w-0 [overflow-wrap:anywhere]">{{ localized(props.param.label, locale) }}</Label>
      <Switch :id="id" :model-value="Boolean(current)" @update:model-value="(on) => emit('update', on)" />
    </div>
    <template v-else>
      <Label :for="id" :required="props.param.required">{{ localized(props.param.label, locale) }}</Label>
      <OptionPicker
        v-if="props.param.kind.kind === 'select' || kind === 'weekday'"
        :id="id"
        :model-value="text"
        :options="choices"
        :title="title"
        @update:model-value="(next) => emit('update', kind === 'weekday' ? Number(next) : next)"
      />
      <Input
        v-else-if="kind === 'number' || kind === 'day'"
        :id="id"
        :model-value="text"
        inputmode="decimal"
        @update:model-value="(next) => emit('update', kind === 'day' ? Number(next) || 1 : String(next))"
      />
      <TimeInput v-else-if="kind === 'time'" :id="id" :model-value="text" @update:model-value="(next) => emit('update', next)" />
      <DateTimePicker v-else-if="kind === 'date'" :id="id" :model-value="text" @update:model-value="(next) => emit('update', next || null)" />
      <Textarea v-else-if="kind === 'long_text'" :id="id" :model-value="text" rows="3" @update:model-value="(next) => emit('update', String(next))" />
      <StoreNodeSelect
        v-else-if="kind === 'store' || kind === 'account'"
        :id="id"
        :model-value="storeId"
        :nodes="stores"
        :placeholder="t('workflow.field.pickStore')"
        :empty-label="props.param.required ? undefined : t('workflow.field.anyStore')"
        @update:model-value="(next) => emit('update', next ? { store: next } : null)"
      />
      <AssetInput
        v-else-if="kind === 'asset'"
        :model-value="typeof current === 'object' ? (current as AssetRef | null) : null"
        label=""
        @update:model-value="(next) => emit('update', next)"
      />
      <CurrencyPicker v-else-if="kind === 'currency'" :id="id" :model-value="text" label="" @update:model-value="(next) => emit('update', next)" />
      <CategorySelect v-else-if="kind === 'category'" :id="id" :model-value="text" :options="categoryChoices" @update:model-value="(next) => emit('update', next || null)" />
      <OptionPicker
        v-else-if="kind === 'budget' || kind === 'goal' || kind === 'source'"
        :id="id"
        :model-value="text"
        :options="choices"
        :title="title"
        @update:model-value="(next) => emit('update', next || null)"
      />
      <template v-else-if="kind === 'workflow'">
        <OptionPicker :id="id" :model-value="text" :options="choices" :title="title" @update:model-value="(next) => emit('update', next || null)" />
        <p class="text-xs text-muted-foreground">{{ t('workflow.field.callableHint') }}</p>
      </template>
      <TargetsField
        v-else-if="kind === 'targets'"
        :value="current"
        :percent="props.params.mode !== 'fixed'"
        @update="(next) => emit('update', next)"
      />
      <Input v-else :id="id" :model-value="text" @update:model-value="(next) => emit('update', String(next))" />
    </template>
    <p v-if="props.error" class="text-xs text-destructive" role="alert">{{ props.error }}</p>
  </div>
</template>
