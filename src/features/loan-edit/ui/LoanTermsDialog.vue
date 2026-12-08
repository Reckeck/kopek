<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { useFormValidation } from '@/shared/lib/form'
import { useSettingsStore } from '@/shared/store/settings'
import { FormDialog } from '@/shared/ui/form-dialog'

import { loanTermsErrors, loanTermsOf } from '../lib/loan-terms'
import { useLoanTermsSave } from '../model/use-loan-terms-save'
import LoanTermsFields from './LoanTermsFields.vue'

/**
 * «Условия» of a loan (accounts-rework W6): the one editor of its terms — what it is, the rate, the payment and its
 * day, the pledge, the creditor. The same block as at creation; the save can be undone from its toast.
 */
const props = defineProps<{ store: Store }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const settings = useSettingsStore()

const draft = ref(loanTermsOf(props.store))
watch(open, (now) => {
  if (now) draft.value = loanTermsOf(props.store)
})
const form = useFormValidation(() => loanTermsErrors(draft.value), { resetOn: open })
const save = useLoanTermsSave(() => (open.value = false))
const errors = computed(() => ({ rate: form.error('rate'), payment: form.error('payment') }))
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="loan-terms"
    form-id="loan-terms-form"
    size="sm"
    :title="t('loanTerms.title')"
    :description="t('loanTerms.description', { name: props.store.name })"
    :pending="save.isPending.value"
    @submit="form.submit(() => save.mutate({ store: props.store, draft }), $event)"
  >
    <LoanTermsFields id="loan-terms" v-model="draft" :currency="props.store.currency ?? settings.baseCurrency" :errors="errors" />
  </FormDialog>
</template>
