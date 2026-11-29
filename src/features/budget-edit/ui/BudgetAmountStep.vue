<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money, MoneyInput } from '@/entities/currency'
import type { FormValidation } from '@/shared/lib/form'
import { FormField } from '@/shared/ui/form-field'
import { SwitchRow } from '@/shared/ui/switch-row'

import { BUDGET_WARN_PERCENT } from '../budget-edit.constants'
import type { BudgetField, BudgetSpending } from '../budget-edit.types'

/**
 * Step 2 (Money 1 · 4): how much, with the category's usual month and how much
 * of the new limit the period already took.
 */
const props = defineProps<{ form: FormValidation<BudgetField>; period: BudgetPeriod; spending: BudgetSpending | null; focus?: boolean }>()
const limit = defineModel<string>('limit', { required: true })
const currency = defineModel<string>('currency', { required: true })
const warn = defineModel<boolean>('warn', { required: true })

const { t } = useI18n()
/** The dialog lands on the field marked `autofocus`: an edit goes straight to the sum. */
const focusAttrs = computed(() => (props.focus ? { autofocus: true } : {}))

/** `36 $ of 50 $ · 72 %`: only a monthly limit in the spending's own currency compares. */
const taken = computed(() => {
  const spending = props.spending
  const cap = Number(limit.value)
  if (!spending || props.period !== 'month' || !(cap > 0) || currency.value.toLowerCase() !== spending.currency.toLowerCase()) return null
  const percent = Math.round((Number(spending.spent) / cap) * 100)
  return { spent: spending.spent, percent }
})

/** A limit many times the usual month is probably a slip of a digit: said softly, not forbidden. */
const FAR_ABOVE = 5
const farAbove = computed(() => {
  const average = Number(props.spending?.average ?? 0)
  const cap = Number(limit.value)
  if (!(average > 0) || !(cap > average * FAR_ABOVE) || props.period !== 'month') return null
  return Math.round(cap / average)
})
</script>

<template>
  <div class="grid gap-4">
    <FormField for="budget-limit" :label="t(`budget.howMuch.${props.period}`)" required>
      <!-- The limit and its currency are one field (Q105); the error is said under it by the field itself. -->
      <MoneyInput
        id="budget-limit"
        v-model:amount="limit"
        v-model:currency="currency"
        size="lg"
        :kinds="['fiat', 'crypto']"
        :error="props.form.error('limit') ?? props.form.error('currency') ?? undefined"
        v-bind="focusAttrs"
      />
      <p v-if="props.spending" class="text-xs text-muted-foreground">
        <template v-if="props.spending.average">
          <i18n-t keypath="budget.usual" tag="span">
            <template #average><Money :amount="props.spending.average" :currency="props.spending.currency" :decimals="0" /></template>
          </i18n-t>
          ·
        </template>
        {{ props.spending.when }} <Money :amount="props.spending.spent" :currency="props.spending.currency" :decimals="0" />
      </p>
      <p v-if="farAbove" class="text-xs text-warning" role="status" data-budget-far>{{ t('budget.farAbove', { times: farAbove }) }}</p>
    </FormField>

    <div v-if="taken" class="flex items-center justify-between gap-3 rounded-lg bg-muted px-3 py-2.5 text-sm">
      <span>{{ t('budget.takenNow') }}</span>
      <i18n-t keypath="budget.takenOf" tag="b" class="tabular-nums">
        <template #spent><Money bare :amount="taken.spent" :currency="currency" :decimals="0" /></template>
        <template #limit><Money :amount="limit" :currency="currency" :decimals="0" /></template>
        <template #percent>{{ taken.percent }}</template>
      </i18n-t>
    </div>

    <SwitchRow id="budget-warn" v-model="warn" :label="t('budget.warnAt', { percent: BUDGET_WARN_PERCENT })" />
  </div>
</template>
