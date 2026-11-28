<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { depositTermsOf, MAX_TERM_MONTHS } from '@/entities/store'
import { firstError, integerInRange, required, useFormValidation } from '@/shared/lib/form'
import { DateTimePicker } from '@/shared/ui/date-time-picker'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'

import { useDepositTermsSave } from '../../model/use-deposit'

/** Q69 «Срок» of a term deposit: the day it was opened and how many months it runs; «Проценты» then shows its end. */
const props = defineProps<{ store: Store }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const save = useDepositTermsSave()

const openedAt = ref('')
const months = ref('')
watch(open, (now) => {
  if (!now) return
  const terms = depositTermsOf(props.store)
  openedAt.value = terms.opened_at ?? ''
  months.value = terms.term_months ? String(terms.term_months) : ''
})
const form = useFormValidation(
  () => ({
    openedAt: months.value.trim() ? required(openedAt.value) : null,
    months: firstError(openedAt.value ? required(months.value) : null, integerInRange(months.value, 1, MAX_TERM_MONTHS)),
  }),
  { resetOn: open },
)

function submit() {
  const terms = depositTermsOf(props.store)
  const next = { ...terms, opened_at: openedAt.value || null, term_months: months.value.trim() ? Number(months.value) : null }
  save.mutate(
    { input: { store_id: props.store.id, terms: next }, before: props.store.deposit ?? null },
    { onSuccess: () => (open.value = false) },
  )
}
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="deposit-term"
    form-id="deposit-term"
    size="sm"
    :title="t('depositTerms.term')"
    :pending="save.isPending.value"
    @submit="form.submit(submit, $event)"
  >
    <div class="grid gap-4" data-deposit-term>
      <FormField for="deposit-opened" :label="t('deposit.openedAt')" :error="form.error('openedAt')">
        <DateTimePicker id="deposit-opened" v-model="openedAt" :invalid="Boolean(form.error('openedAt'))" />
      </FormField>
      <FormField for="deposit-months" :label="t('deposit.termMonths')" :error="form.error('months')">
        <Input id="deposit-months" v-model="months" inputmode="numeric" autocomplete="off" />
      </FormField>
    </div>
  </FormDialog>
</template>
