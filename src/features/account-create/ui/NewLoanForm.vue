<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { MoneyInput } from '@/entities/currency'
import { emptyLoanTerms, LoanTermsFields, loanTermsErrors } from '@/features/loan-edit/@x/account-create'
import { freeName, nameTaken } from '@/features/subaccount-create/@x/account-create'
import { useStoreTree } from '@/shared/api/queries'
import { localDay } from '@/shared/lib/datetime'
import { nonNegativeAmount, useFormValidation } from '@/shared/lib/form'
import { useSettingsStore } from '@/shared/store/settings'
import { Button } from '@/shared/ui/button'
import { DateTimePicker } from '@/shared/ui/date-time-picker'
import { FormField } from '@/shared/ui/form-field'
import { InfoRow } from '@/shared/ui/info-row'
import { Input } from '@/shared/ui/input'

import { openingDayError } from '../lib/account-kinds'
import { type NewLoanDraft, newLoanInput, owesNow } from '../lib/new-loan'
import type { NewAccountRequest } from '../model/use-account-create'

/**
 * «Кредит или ипотека» of «Новый счёт» (accounts-rework W6): what it is, the name (the kind's when left empty), how
 * much is owed today — typed as a plain sum, kept as a debt — and since when, then the terms the loan's page edits:
 * the rate, the payment and its day, the pledge, the creditor. The new loan has «Условия» and sits in «Долги» at once.
 */
const props = defineProps<{ pending: boolean }>()
const emit = defineEmits<{ submit: [request: NewAccountRequest] }>()
const { t } = useI18n()
const settings = useSettingsStore()
const tree = useStoreTree()

const today = localDay()
const draft = ref<NewLoanDraft>({ name: '', amount: '', currency: settings.baseCurrency, at: today, terms: emptyLoanTerms() })
const owes = computed(() => owesNow(draft.value))
/** The names of the top-level accounts: a new one may not repeat them (the core's R5). */
const rootNames = computed(() => (tree.data.value ?? []).map((node) => node.store.name))
/** «Ипотека», «Кредит»… — the first free of them: the name when none is typed. */
const fallbackName = computed(() => freeName(rootNames.value, t(`liabilityKind.${draft.value.terms.kind}`)))
const atError = computed(() => {
  const key = owes.value ? openingDayError(draft.value.at, today) : null
  return key ? t(key) : null
})
const form = useFormValidation(() => ({
  ...loanTermsErrors(draft.value.terms),
  name: draft.value.name.trim() && nameTaken(rootNames.value, draft.value.name) ? t('newLoan.nameTaken') : null,
  amount: nonNegativeAmount(draft.value.amount),
  at: atError.value,
}))
const errors = computed(() => ({ rate: form.error('rate'), payment: form.error('payment') }))
function save() {
  emit('submit', { input: newLoanInput(draft.value, fallbackName.value, today), rent: null, pages: [] })
}
</script>

<template>
  <form id="new-loan-form" class="grid gap-3" data-new-loan-form @submit.prevent="form.submit(save, $event)">
    <LoanTermsFields id="new-loan" v-model="draft.terms" :currency="draft.currency" :errors="errors">
      <FormField for="new-loan-name" :label="t('newAccount.name')" :error="form.error('name')">
        <Input
          id="new-loan-name"
          v-model="draft.name"
          autocomplete="off"
          :placeholder="fallbackName"
          :aria-invalid="Boolean(form.error('name')) || undefined"
        />
      </FormField>
      <FormField for="new-loan-amount" :label="t('newLoan.amount')" :hint="t('newLoan.amountHint')" :error="form.error('amount')">
        <MoneyInput
          id="new-loan-amount"
          v-model:amount="draft.amount"
          v-model:currency="draft.currency"
          size="box"
          placeholder="0"
          :calculator="false"
          :kinds="['fiat']"
          :invalid="Boolean(form.error('amount'))"
          :aria-label="t('newLoan.amount')"
        />
      </FormField>
      <div v-if="owes" class="grid">
        <InfoRow :label="t('newAccount.at')" :info="t('newLoan.atInfo')" for="new-loan-at" data-new-account-at>
          <DateTimePicker id="new-loan-at" v-model="draft.at" row-label="" :max="today" :invalid="Boolean(form.error('at'))" />
        </InfoRow>
        <p v-if="form.error('at')" class="pt-1 text-xs text-destructive" role="alert">{{ form.error('at') }}</p>
      </div>
    </LoanTermsFields>
    <Button type="submit" size="lg" class="w-full" :loading="props.pending" data-new-account-save>{{ t('newAccount.create') }}</Button>
  </form>
</template>
