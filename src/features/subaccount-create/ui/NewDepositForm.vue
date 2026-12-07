<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { MoneyInput } from '@/entities/currency'
import { addMonths, depositBanks } from '@/entities/store'
import { useStoreTree } from '@/shared/api/queries'
import { useFormValidation } from '@/shared/lib/form'
import { formatDate } from '@/shared/lib/format'
import { localDate } from '@/shared/lib/planning'
import { useSettingsStore } from '@/shared/store/settings'
import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'

import {
  bankSiblings,
  depositNameError,
  depositPlaceErrors,
  depositPlaceTerms,
  emptyDepositPlace,
  freeName,
  type NewDepositDraft,
  newDepositInput,
} from '../lib/deposit-place'
import { useDepositCreate } from '../model/use-deposit-place'
import DepositPlaceFields from './DepositPlaceFields.vue'

/**
 * «Вклад или накопительный» of «Новый счёт» (owner 07.12): a short form of its own — what it is, the bank (the only one
 * preselected, «Новый банк» typed in place), the name, how much is there now, the rate, a вклад's dates, the rest folded
 * away. It makes a real sub-account under the bank with its type and terms: «Проценты» and «Условия» are there at once.
 */
const emit = defineEmits<{ created: [store: Store] }>()
const { t } = useI18n()
const settings = useSettingsStore()
const tree = useStoreTree()
const banks = computed(() => depositBanks(tree.data.value ?? []))

const today = localDate(new Date())
const draft = ref<NewDepositDraft>({ ...emptyDepositPlace(banks.value, today), name: '', amount: '', currency: settings.baseCurrency })
// The tree may arrive after the form: the bank is preselected then, unless something was picked or typed already.
watch(banks, (now) => {
  const bank = draft.value.bank
  if (!bank.bankId && !bank.name) draft.value.bank = emptyDepositPlace(now, today).bank
})
// The sum starts in the picked bank's currency.
watch(
  () => draft.value.bank.bankId,
  (id) => {
    const currency = banks.value.find((node) => node.store.id === id)?.store.currency
    if (currency && !draft.value.amount.trim()) draft.value.currency = currency
  },
  { immediate: true },
)
/** The names the bank's sub-accounts already have: a new one may not repeat them (the core's R5). */
const siblings = computed(() => bankSiblings(tree.data.value ?? [], draft.value.bank))
/** «Накопительный», «Вклад до <день>», «ПДС» — the first free of them under the bank: the name when none is typed. */
const fallbackName = computed(() => {
  const terms = draft.value.terms
  const months = Number(terms.months)
  const dated = draft.value.subType === 'deposit' && terms.openedAt && months > 0
  const base = dated
    ? t('depositPlace.names.depositUntil', { date: formatDate(addMonths(terms.openedAt, months)) })
    : t(`depositPlace.names.${draft.value.subType}`)
  return freeName(siblings.value, base)
})

const form = useFormValidation(() => ({
  ...depositPlaceErrors(draft.value, tree.data.value ?? [], {
    tooLong: t('depositTopup.tooLong'),
    bankTaken: t('depositPlace.bankTaken'),
  }),
  name: depositNameError(draft.value, siblings.value, t('depositPlace.nameTaken')),
}))
const create = useDepositCreate((store) => emit('created', store))
function save() {
  const value = draft.value
  create.mutate({
    bank: value.bank,
    currency: value.currency,
    input: (bankId) => newDepositInput(value, bankId, fallbackName.value, today),
    terms: depositPlaceTerms(value, today),
  })
}
const errors = computed(() => ({ bank: form.error('bank'), rate: form.error('rate'), months: form.error('months'), topup: form.error('topup') }))
</script>

<template>
  <form id="new-deposit-form" class="grid gap-3" data-new-deposit-form @submit.prevent="form.submit(save, $event)">
    <DepositPlaceFields id="new-deposit" v-model="draft" :banks="banks" :errors="errors">
      <FormField for="new-deposit-name" :label="t('newAccount.name')" :error="form.error('name')">
        <Input
          id="new-deposit-name"
          v-model="draft.name"
          autocomplete="off"
          :placeholder="fallbackName"
          :aria-invalid="Boolean(form.error('name')) || undefined"
        />
      </FormField>
      <FormField for="new-deposit-amount" :label="t('newAccount.amount')" :hint="t('depositPlace.amountHint')">
        <MoneyInput
          id="new-deposit-amount"
          v-model:amount="draft.amount"
          v-model:currency="draft.currency"
          size="box"
          placeholder="0"
          :calculator="false"
          :kinds="['fiat']"
          :aria-label="t('newAccount.amount')"
        />
      </FormField>
    </DepositPlaceFields>
    <Button type="submit" class="h-11 w-full text-base" :loading="create.isPending.value" data-new-account-save>{{ t('newAccount.create') }}</Button>
  </form>
</template>
