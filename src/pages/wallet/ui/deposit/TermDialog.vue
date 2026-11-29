<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { DEFAULT_TERM_MONTHS, DepositCloseRow, DepositTopupRow, depositTermsOf, MAX_TERM_MONTHS, topupTooLong } from '@/entities/store'
import { firstError, integerInRange, required, useFormValidation } from '@/shared/lib/form'
import { DateTimePicker } from '@/shared/ui/date-time-picker'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'

import { useDepositTermsSave } from '../../model/use-deposit'

/**
 * Q69 «Срок» of a term deposit: the day it was opened and the day it closes (Q95, a calendar; the core keeps the whole
 * months between them) and its top-up window (Q99); «Проценты» then shows its end. A deposit without a term starts on 12 months once it has a day.
 */
const props = defineProps<{ store: Store }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const save = useDepositTermsSave()

const openedAt = ref('')
const months = ref('')
const topupMonths = ref<number | null>(null)
watch(open, (now) => {
  if (!now) return
  const terms = depositTermsOf(props.store)
  openedAt.value = terms.opened_at ?? ''
  months.value = terms.term_months ? String(terms.term_months) : terms.opened_at ? String(DEFAULT_TERM_MONTHS) : ''
  topupMonths.value = terms.topup_months ?? null
})
/** The term as a number, or null while blank or not a number. */
const termMonths = () => (months.value.trim() && Number.isInteger(Number(months.value)) ? Number(months.value) : null)
const form = useFormValidation(
  () => ({
    openedAt: months.value.trim() ? required(openedAt.value) : null,
    months: firstError(openedAt.value ? required(months.value) : null, integerInRange(months.value, 1, MAX_TERM_MONTHS)),
    topup: topupTooLong(topupMonths.value, termMonths()) ? t('depositTopup.tooLong') : null,
  }),
  { resetOn: open },
)

function submit() {
  const terms = depositTermsOf(props.store)
  const next = {
    ...terms,
    opened_at: openedAt.value || null,
    term_months: months.value.trim() ? Number(months.value) : null,
    topup_months: topupMonths.value ?? undefined,
  }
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
      <div class="grid gap-1.5">
        <DepositCloseRow id="deposit-closes" v-model="months" :opened-at="openedAt" :invalid="Boolean(form.error('months'))" />
        <p v-if="form.error('months')" class="text-xs text-destructive" role="alert">{{ form.error('months') }}</p>
      </div>
      <DepositTopupRow id="deposit-topup-until" v-model="topupMonths" :opened-at="openedAt" :term-months="termMonths()" :error="form.error('topup')" />
    </div>
  </FormDialog>
</template>
