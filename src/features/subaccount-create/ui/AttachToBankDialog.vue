<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { depositBanks } from '@/entities/store'
import { useStoreTree } from '@/shared/api/queries'
import { useFormValidation } from '@/shared/lib/form'
import { localDate } from '@/shared/lib/planning'
import { useSettingsStore } from '@/shared/store/settings'
import { FormDialog } from '@/shared/ui/form-dialog'

import { depositPlaceErrors, depositPlaceTerms, type DepositPlaceDraft, emptyDepositPlace } from '../lib/deposit-place'
import { useAttachToBank } from '../model/use-deposit-place'
import DepositPlaceFields from './DepositPlaceFields.vue'

/**
 * «Перенести в банк» (owner 07.12 «Переноси»): a «вклад» kept as an account of its own goes under a bank — the bank
 * (the only one preselected, «Новый банк» typed in place), what it is, the rate. The operations and the balance stay;
 * the page then shows «Проценты» and «Условия». The move can be undone from its toast.
 */
const props = defineProps<{ store: Pick<Store, 'id' | 'name' | 'currency'> }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const settings = useSettingsStore()
const tree = useStoreTree(open)
const banks = computed(() => depositBanks(tree.data.value ?? [], props.store.id))

const today = () => localDate(new Date())
const draft = ref<DepositPlaceDraft>(emptyDepositPlace(banks.value, today()))
watch(open, (now) => {
  if (now) draft.value = emptyDepositPlace(banks.value, today())
})
// The tree may arrive after the sheet opens: the bank is preselected then, unless one was picked or typed already.
watch(banks, (list) => {
  const bank = draft.value.bank
  if (!bank.bankId && !bank.name) draft.value.bank = emptyDepositPlace(list, today()).bank
})
const form = useFormValidation(
  () =>
    depositPlaceErrors(draft.value, tree.data.value ?? [], {
      tooLong: t('depositTopup.tooLong'),
      bankTaken: t('depositPlace.bankTaken'),
    }),
  { resetOn: open },
)
const attach = useAttachToBank(() => (open.value = false))
function save() {
  attach.mutate({
    storeId: props.store.id,
    bank: draft.value.bank,
    currency: props.store.currency ?? settings.baseCurrency,
    subType: draft.value.subType,
    terms: depositPlaceTerms(draft.value, today()),
  })
}
const errors = computed(() => ({ bank: form.error('bank'), rate: form.error('rate'), months: form.error('months'), topup: form.error('topup') }))
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="attach-to-bank"
    form-id="attach-to-bank"
    size="sm"
    :title="t('attachToBank.title')"
    :description="t('attachToBank.description', { name: props.store.name })"
    :submit-label="t('attachToBank.submit')"
    :pending="attach.isPending.value"
    @submit="form.submit(save, $event)"
  >
    <DepositPlaceFields id="attach-to-bank" v-model="draft" :banks="banks" :errors="errors" />
  </FormDialog>
</template>
