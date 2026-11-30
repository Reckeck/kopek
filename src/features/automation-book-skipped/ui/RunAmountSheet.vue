<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { positiveAmount, useFormValidation } from '@/shared/lib/form'
import { formatDayMonth } from '@/shared/lib/format'
import { AmountInput } from '@/shared/ui/amount-input'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'

import { startAmount } from '../lib/book-skipped'
import type { RunActions } from '../model/use-run-actions'

/** The amount of «Записать» for a repeat whose amount differs («Сумма каждый раз разная», Q123): asked, then booked at once. */
const props = defineProps<{ runActions: RunActions }>()
const { t } = useI18n()
const entry = computed(() => props.runActions.sheet.value)
const open = computed({
  get: () => entry.value !== null,
  set: (value: boolean) => {
    if (!value) props.runActions.sheet.value = null
  },
})
const amount = ref('')
watch(entry, (shown) => (amount.value = startAmount(shown)))
const form = useFormValidation(() => ({ amount: positiveAmount(amount.value) }), { resetOn: open })
/** The title keeps its run while the sheet slides away. */
const name = ref('')
const day = ref('')
watch(entry, (shown) => {
  if (!shown) return
  name.value = shown.name
  day.value = formatDayMonth(shown.as_of ?? shown.at)
})

function submit() {
  const shown = entry.value
  if (shown) props.runActions.record(shown, amount.value, () => (open.value = false))
}
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="book-skipped"
    :title="t('bookSkipped.title')"
    :description="t('bookSkipped.lead', { name, date: day })"
    form-id="book-skipped-form"
    :submit-label="t('bookSkipped.action')"
    :pending="props.runActions.pending()"
    @submit="form.submit(submit, $event)"
  >
    <FormField for="book-skipped-amount" :label="t('automations.confirm.amount')" required :error="form.error('amount')">
      <AmountInput id="book-skipped-amount" v-model="amount" data-book-skipped-amount />
    </FormField>
  </FormDialog>
</template>
