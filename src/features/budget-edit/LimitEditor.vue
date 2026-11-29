<script setup lang="ts">
// money: plain — the field error names the parent's limit as text
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'

import { useCategories } from '@/shared/api/queries'
import { categoryKeyLabel } from '@/shared/lib/categories'
import { parseDecimal } from '@/shared/lib/decimal'
import { decimalMark } from '@/shared/lib/decimal-mark'
import { positiveAmount, useFormValidation } from '@/shared/lib/form'
import { currencySymbol, formatMoney } from '@/shared/lib/format'
import { useIsPhone } from '@/shared/lib/phone'
import { useSettingsStore } from '@/shared/store/settings'
import { AmountKeypad } from '@/shared/ui/amount-keypad'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { KeypadAmount } from '@/shared/ui/keypad-amount'
import { OptionPicker } from '@/shared/ui/option-picker'

import { useBudgetDelete } from './model/use-budget-delete'
import { useCategoryHistory } from './model/use-category-history'
import { useLimitSave } from './model/use-limit-save'
import { parentLimit } from './lib/parent-limit'
import LimitHints from './ui/LimitHints.vue'
import ParentLimitCard from './ui/ParentLimitCard.vue'

/**
 * A category's limit (phone 527781, desktop 993833): the sum on the keypad (typed on a desktop), what the category
 * spent lately with chips that set the sum from it, the period, the warning, «Сохранить» and «Убрать лимит».
 * `budget` edits a stored limit; without it a new one is made for `category`.
 */
const props = withDefaults(defineProps<{ budget?: Budget | null; category?: string }>(), { budget: null, category: '' })
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const phone = useIsPhone()
const settings = useSettingsStore()
const categories = useCategories()

const categoryKey = computed(() => {
  const target = props.budget?.target
  return target && typeof target === 'object' && 'category' in target ? target.category : props.category
})
const name = computed(() => categoryKeyLabel(categoryKey.value, categories.data.value, t))
const limit = ref('')
const period = ref<BudgetPeriod>('month')
const warn = ref(true)
const currency = computed(() => props.budget?.currency ?? (settings.vault?.budget_currency || settings.baseCurrency))
watch(open, (isOpen) => {
  if (!isOpen) return
  limit.value = props.budget?.limit ?? ''
  period.value = props.budget?.period ?? 'month'
  warn.value = props.budget?.warn ?? true
})

const { month, histories } = useCategoryHistory(currency, open)
const history = computed(() => histories.value.get(categoryKey.value) ?? null)
const WARN = computed(() => [
  { value: 'near', label: t('limitEditor.warn.near') },
  { value: 'over', label: t('limitEditor.warn.over') },
])

/** A subcategory (boards 524088, 1000241): its parent's limit covers it, so its own may not be bigger. */
const budgets = useQuery({ queryKey: ['budgets'], queryFn: () => call<Budget[]>('list_budgets'), enabled: open })
const parent = computed(() =>
  parentLimit(
    budgets.data.value ?? [],
    categories.data.value ?? [],
    categoryKey.value,
    period.value,
    Number(parseDecimal(limit.value) ?? 0),
    props.budget?.id ?? null,
  ),
)
const isChild = computed(() => Boolean(categories.data.value?.find((entry) => entry.key === categoryKey.value)?.parent))
const overParent = () => {
  const info = parent.value
  if (!info || Number(parseDecimal(limit.value) ?? 0) <= info.limit) return null
  const amount = formatMoney(String(info.limit), { decimals: 0, currency: info.currency })
  return t('subcatBudget.tooHigh', { amount, name: categoryKeyLabel(info.parent, categories.data.value, t) })
}
const form = useFormValidation<'limit'>(() => ({ limit: positiveAmount(limit.value) ?? overParent() }), { resetOn: open })
const amount = ref<InstanceType<typeof KeypadAmount>>()
// The hero and keypad sizes lose to the input's and button's own `text-sm` in `cn`, so they go on the inner element.
const HERO_DIGITS = '[&_input]:text-hero'
const KEYPAD_DIGITS = '[&_button]:h-12 [&_button]:text-keypad'
const save = useLimitSave(() => (open.value = false))
const remove = useBudgetDelete()

function submit(event: Event) {
  form.submit(() => {
    const input: BudgetInput = {
      active: props.budget?.active ?? true,
      target: { category: categoryKey.value },
      period: period.value,
      limit: limit.value.trim(),
      currency: currency.value.toLowerCase(),
      warn: warn.value,
    }
    save.mutate({ before: props.budget, base: props.budget, name: name.value, input })
  }, event)
}
function removeLimit() {
  if (!props.budget) return
  remove.mutate({ budget: props.budget, name: name.value }, { onSuccess: () => (open.value = false) })
}
</script>

<template>
  <Dialog overlay="limit" v-model:open="open" plain size="sheet" :title="t('limitEditor.title', { name })">
    <form id="limit-form" class="grid gap-2" data-limit-editor @submit.prevent="submit">
      <FormField for="limit-amount" :error="form.error('limit')">
        <KeypadAmount
          id="limit-amount"
          ref="amount"
          v-model="limit"
          :size="phone ? 'hero' : 'box'"
          :invalid="Boolean(form.error('limit'))"
          :aria-label="t('limitEditor.amount')"
          :class="phone && HERO_DIGITS"
        >
          <template #suffix>{{ currencySymbol(currency) }}</template>
        </KeypadAmount>
      </FormField>
      <ParentLimitCard v-if="parent" :info="parent" />
      <LimitHints v-model:period="period" :history="history" :currency="currency" :month="month" @pick="limit = String($event)" />
      <OptionPicker
        :model-value="warn ? 'near' : 'over'"
        variant="row"
        :label="t('limitEditor.warnLabel')"
        :title="t('limitEditor.warnLabel')"
        :options="WARN"
        data-limit-warn
        @update:model-value="warn = $event === 'near'"
      />
      <p v-if="!phone" class="text-xs text-muted-foreground">{{ t('limitEditor.keys') }}</p>
      <AmountKeypad
        :decimal-mark="decimalMark()"
        :class="KEYPAD_DIGITS"
        @digit="amount?.press({ kind: 'digit', value: $event })"
        @decimal="amount?.press({ kind: 'decimal' })"
        @backspace="amount?.press({ kind: 'backspace' })"
        @operator="amount?.press({ kind: 'operator', value: $event })"
      />
      <!-- The board's actions sit right under the keypad, without the footer's rule. -->
      <div class="flex gap-2 pt-1">
        <Button type="submit" class="h-11 flex-1" :loading="save.isPending.value" data-limit-save>{{ t('actions.save') }}</Button>
        <Button
          v-if="props.budget"
          type="button"
          variant="ghost"
          class="h-11 px-5"
          :loading="remove.isPending.value"
          data-limit-remove
          @click="removeLimit"
        >
          {{ t(isChild ? 'subcatBudget.removeOwn' : 'limitEditor.remove') }}
        </Button>
      </div>
    </form>
  </Dialog>
</template>
