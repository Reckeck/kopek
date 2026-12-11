<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { CurrencyPicker } from '@/entities/currency'
import { useFormValidation } from '@/shared/lib/form'
import { AmountInput } from '@/shared/ui/amount-input'
import { Button } from '@/shared/ui/button'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'

import { type ForeignSpendField, foreignSpendErrors, foreignSpendFormOf, foreignSpendOfForm } from '../lib/foreign-spend'
import { type ForeignSpendSave, useSetForeignSpend } from '../model/use-foreign-spend'

/**
 * «Оплата в другой валюте» of an account (card-fx D4): the currency Quick add opens in for this account (blank — its own)
 * and the card's conversion fee in percent, which only feeds the proposal of what is charged. Both are optional; the
 * fee is checked on save (rule 13). `setting` is what the account has now — its own or its parent's (the form starts on
 * it); saving writes the account's own setting.
 */
const props = defineProps<{ storeId: string; setting: ForeignSpend | null; own: ForeignSpend | null }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const save = useSetForeignSpend()

const form = ref(foreignSpendFormOf(props.setting))
watch(open, (now) => {
  if (now) form.value = foreignSpendFormOf(props.setting)
})
const checks = useFormValidation<ForeignSpendField>(() => foreignSpendErrors(form.value), { resetOn: open })

function write(setting: ForeignSpendSave['setting']) {
  save.mutate({ storeId: props.storeId, setting, before: props.own }, { onSuccess: () => (open.value = false) })
}
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="foreign-spend"
    form-id="foreign-spend"
    size="sm"
    :title="t('foreignSpend.title')"
    :pending="save.isPending.value"
    @submit="checks.submit(() => write(foreignSpendOfForm(form)), $event)"
  >
    <div class="grid gap-4" data-foreign-spend-form>
      <FormField for="foreign-spend-currency" :label="t('foreignSpend.currency')" :hint="t('foreignSpend.currencyHint')">
        <CurrencyPicker id="foreign-spend-currency" v-model="form.currency" label="" allow-empty :placeholder="t('foreignSpend.ownCurrency')" />
      </FormField>
      <FormField for="foreign-spend-fee" :label="t('foreignSpend.fee')" :hint="t('foreignSpend.feeHint')" :error="checks.error('feePercent')">
        <AmountInput id="foreign-spend-fee" v-model="form.feePercent" :decimals="2" :calculator="false" :aria-invalid="Boolean(checks.error('feePercent')) || undefined">
          <template #suffix>%</template>
        </AmountInput>
      </FormField>
    </div>
    <template v-if="props.own" #footer-end>
      <Button variant="outline" type="button" :disabled="save.isPending.value" data-foreign-spend-remove @click="write(null)">
        {{ t('foreignSpend.remove') }}
      </Button>
    </template>
  </FormDialog>
</template>
