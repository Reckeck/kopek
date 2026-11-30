<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { CategorySelect } from '@/entities/category'
import { MoneyInput } from '@/entities/currency'
import { PeriodRulePicker } from '@/entities/operation-period'
import { useCategories } from '@/shared/api/queries'
import { categoryOptions } from '@/shared/lib/categories'
import type { FieldError } from '@/shared/lib/form'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import type { TemplateDraft, TemplateField } from '../../lib/template-draft'

/**
 * A template's fields (spec redesign-b B13, board «Templates — Phone»): name, income or expense, category, account (the
 * owner's ready picker in `#account`, rule 14), an optional amount and «За что» (a default period rule). The messages
 * come from the owner after a save was tried (rule 13); `refusal` is the core's own (a taken name).
 */
defineSlots<{ account(props: { invalid: boolean }): unknown }>()
const props = defineProps<{ errors: Partial<Record<TemplateField, FieldError | undefined>>; currency: string }>()
const draft = defineModel<TemplateDraft>({ required: true })
const { t } = useI18n()
const KINDS: TemplateKind[] = ['income', 'expense']
const GROUPS = { income: ['income', 'savings'], expense: ['daily', 'fixed', 'savings'] } as const
const categories = useCategories()
const options = computed(() => categoryOptions(categories.data.value, t, GROUPS[draft.value.kind]))
const amount = computed({ get: () => draft.value.amount, set: (value: string) => (draft.value.amount = value) })
const currency = computed({ get: () => props.currency, set: () => undefined })

function pickKind(value: unknown) {
  if ((value === 'income' || value === 'expense') && value !== draft.value.kind) draft.value = { ...draft.value, kind: value, categories: [] }
}
</script>

<template>
  <div class="grid gap-4" data-template-editor>
    <FormField for="template-name" :label="t('templates.name')" required :error="props.errors.name ?? undefined">
      <Input id="template-name" v-model="draft.name" maxlength="60" autocomplete="off" :placeholder="t('templates.namePlaceholder')" />
    </FormField>
    <ToggleGroup type="single" variant="segmented" :spacing="1" class="w-full" :model-value="draft.kind" @update:model-value="pickKind">
      <ToggleGroupItem v-for="kind in KINDS" :key="kind" :value="kind" class="flex-1" :data-template-kind="kind">{{ t(`templates.kind.${kind}`) }}</ToggleGroupItem>
    </ToggleGroup>
    <FormField :label="t('quickAdd.category')" required :error="props.errors.category ?? undefined">
      <CategorySelect v-model="draft.categories" multiple :options="options" :invalid="Boolean(props.errors.category)" />
    </FormField>
    <FormField for="template-store" :label="t('quickAdd.accountRow')" required :error="props.errors.storeId ?? undefined">
      <slot name="account" :invalid="Boolean(props.errors.storeId)" />
    </FormField>
    <FormField for="template-amount" :label="t('templates.amount')" :hint="t('templates.amountHint')" :error="props.errors.amount ?? undefined">
      <MoneyInput id="template-amount" v-model:amount="amount" v-model:currency="currency" fixed :calculator="false" :invalid="Boolean(props.errors.amount)" />
    </FormField>
    <PeriodRulePicker v-model:choice="draft.choice" v-model:custom="draft.custom" :label="t('period.chip.label')" />
  </div>
</template>
