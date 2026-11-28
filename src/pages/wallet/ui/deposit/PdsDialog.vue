<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { depositTermsOf, INCOME_BRACKETS } from '@/entities/store'
import { required, useFormValidation } from '@/shared/lib/form'
import { DateTimePicker } from '@/shared/ui/date-time-picker'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'
import { OptionPicker } from '@/shared/ui/option-picker'

import { useDepositTermsSave } from '../../model/use-deposit'

/**
 * Q69 «Господдержка ПДС»: the day of the first contribution (the ten years of co-financing run from it) and the monthly
 * income bracket that sets how much the state adds per rouble.
 */
const props = defineProps<{ store: Store }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const save = useDepositTermsSave()

const first = ref('')
const bracket = ref<string>('low')
watch(open, (now) => {
  if (!now) return
  const pds = depositTermsOf(props.store).pds
  first.value = pds?.first_contribution_at ?? ''
  bracket.value = pds?.income_bracket ?? 'low'
})
const brackets = computed(() => INCOME_BRACKETS.map((value) => ({ value, label: t(`deposit.pds.brackets.${value}`) })))
const form = useFormValidation(() => ({ first: required(first.value) }), { resetOn: open })

function submit() {
  const terms = depositTermsOf(props.store)
  const pds = { first_contribution_at: first.value, income_bracket: bracket.value as IncomeBracket }
  save.mutate(
    { input: { store_id: props.store.id, terms: { ...terms, pds } }, before: props.store.deposit ?? null },
    { onSuccess: () => (open.value = false) },
  )
}
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="deposit-pds"
    form-id="deposit-pds"
    size="sm"
    :title="t('deposit.pds.title')"
    :description="t('deposit.pds.hint')"
    :pending="save.isPending.value"
    @submit="form.submit(submit, $event)"
  >
    <div class="grid gap-4" data-deposit-pds-form>
      <FormField for="deposit-pds-first" :label="t('deposit.pds.firstContribution')" required :error="form.error('first')">
        <DateTimePicker id="deposit-pds-first" v-model="first" :invalid="Boolean(form.error('first'))" />
      </FormField>
      <FormField for="deposit-pds-bracket" :label="t('deposit.pds.bracket')">
        <OptionPicker id="deposit-pds-bracket" v-model="bracket" :title="t('deposit.pds.bracket')" :options="brackets" />
      </FormField>
    </div>
  </FormDialog>
</template>
