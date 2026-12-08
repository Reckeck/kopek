<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { LoanTermsDialog } from '@/features/loan-edit'
import { useContacts, useStoreTree } from '@/shared/api/queries'
import { useSettingsStore } from '@/shared/store/settings'

import SettingsCard from './SettingsCard.vue'
import SettingsRow from './SettingsRow.vue'

/**
 * «Условия» of a loan (accounts-rework W6): what it is, the rate, the payment a month and its day, the pledged
 * property and the creditor. Every row opens the one editor of the terms; a loan made before has them all empty.
 */
const props = defineProps<{ store: Store }>()
const { t } = useI18n()
const settings = useSettingsStore()
const tree = useStoreTree()
const contacts = useContacts()
const open = ref(false)

const terms = computed(() => props.store.liability)
const none = computed(() => t('accountSettings.none'))
const currency = computed(() => props.store.currency ?? settings.baseCurrency)
const pledge = computed(() => (tree.data.value ?? []).find((node) => node.store.id === props.store.secured_by)?.store.name)
const creditor = computed(() => (contacts.data.value ?? []).find((contact) => contact.id === props.store.contact_id)?.name)
</script>

<template>
  <SettingsCard :title="t('loanTerms.title')" data-loan-terms-card data-tour="account-settings-loan">
    <SettingsRow :label="t('loanTerms.kind')" :value="terms ? t(`liabilityKind.${terms.kind}`) : none" data-loan-row="kind" @click="open = true" />
    <SettingsRow :label="t('liability.rate')" :value="terms?.rate ? `${terms.rate} %` : none" data-loan-row="rate" @click="open = true" />
    <SettingsRow :label="t('loanTerms.payment')" :value="terms?.monthly_payment ? undefined : none" data-loan-row="payment" @click="open = true">
      <template v-if="terms?.monthly_payment" #value><Money :amount="terms.monthly_payment" :currency="currency" :convert="false" /></template>
    </SettingsRow>
    <SettingsRow
      :label="t('liability.dueDay')"
      :value="terms?.due_day ? t('dayOfMonth.value', { day: terms.due_day }) : none"
      data-loan-row="day"
      @click="open = true"
    />
    <SettingsRow :label="t('loanTerms.pledge')" :value="pledge ?? none" data-loan-row="pledge" @click="open = true" />
    <SettingsRow :label="t('loanTerms.owedTo')" :value="creditor ?? none" data-loan-row="creditor" @click="open = true" />
    <LoanTermsDialog v-model:open="open" :store="props.store" />
  </SettingsCard>
</template>
