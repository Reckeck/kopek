<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { CurrencyPicker } from '@/entities/currency'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { OptionPicker } from '@/shared/ui/option-picker'

/**
 * «Для договоров и отправки» and «По умолчанию в документах» of a company (boards 860507 / 1014871): who signs and on
 * what, the contact person, the e-mail documents go to, the documents' language, currency and payment term.
 */
const company = defineModel<CompanyDraft>({ required: true })
const props = defineProps<{ problems: Partial<Record<RequisiteField, string>> }>()
const emit = defineEmits<{ edited: [field: RequisiteField] }>()
const { t } = useI18n()
const id = (field: string) => `contact-docs-${field}`

const signer = computed({
  get: () => company.value.requisites.signer,
  set: (value: string) => (company.value = { ...company.value, requisites: { ...company.value.requisites, signer: value } }),
})
const basis = computed({
  get: () => company.value.requisites.basis,
  set: (value: string) => (company.value = { ...company.value, requisites: { ...company.value.requisites, basis: value } }),
})
const email = computed({
  get: () => company.value.docs_email,
  set: (value: string) => {
    company.value = { ...company.value, docs_email: value }
    emit('edited', 'docs_email')
  },
})
const LANGUAGES = ['ru', 'en', 'en+ru']
const languages = computed(() => [
  { value: '', label: t('companyFields.bySet') },
  ...LANGUAGES.map((code) => ({ value: code, label: code.toUpperCase().replace('+', ' + ') })),
])
const language = computed({
  get: () => company.value.defaults.language,
  set: (value: string) => (company.value = { ...company.value, defaults: { ...company.value.defaults, language: value } }),
})
const currency = computed({
  get: () => company.value.defaults.currency?.toUpperCase() ?? '',
  set: (value: string) => (company.value = { ...company.value, defaults: { ...company.value.defaults, currency: value ? value.toLowerCase() : null } }),
})
const days = computed({
  get: () => (company.value.defaults.payment_days == null ? '' : String(company.value.defaults.payment_days)),
  set: (value: string | number) => {
    const parsed = Number.parseInt(String(value), 10)
    company.value = { ...company.value, defaults: { ...company.value.defaults, payment_days: Number.isFinite(parsed) && parsed >= 0 ? parsed : null } }
  },
})
</script>

<template>
  <div class="grid gap-1" data-contact-docs>
    <p class="pt-3 text-xs text-muted-foreground">{{ t('companyFields.forDocs') }}</p>
    <FormField :for="id('signer')" :label="t('companyFields.signer')">
      <Input :id="id('signer')" v-model="signer" class="h-12 text-base" autocomplete="off" />
    </FormField>
    <FormField :for="id('basis')" :label="t('companyFields.basis')">
      <Input :id="id('basis')" v-model="basis" class="h-12 text-base" autocomplete="off" />
    </FormField>
    <FormField :for="id('person')" :label="t('companyFields.contactPerson')">
      <Input :id="id('person')" v-model="company.contact_person" class="h-12 text-base" autocomplete="off" />
    </FormField>
    <FormField :for="id('email')" :label="t('companyFields.docsEmail')" :error="props.problems.docs_email">
      <Input :id="id('email')" v-model="email" type="email" class="h-12 text-base" autocomplete="off" data-contact-field="docs_email" />
    </FormField>
    <p class="pt-3 text-xs text-muted-foreground">{{ t('companyFields.defaults') }}</p>
    <div class="grid grid-cols-2 gap-2">
      <FormField :for="id('language')" class="col-span-2 @sm:col-span-1" :label="t('companyFields.language')">
        <OptionPicker :id="id('language')" v-model="language" :options="languages" :title="t('companyFields.language')" />
      </FormField>
      <CurrencyPicker :id="id('currency')" v-model="currency" class="col-span-2 @sm:col-span-1" :label="t('companyFields.currency')" allow-empty :kinds="['fiat']" />
      <FormField :for="id('days')" class="col-span-2" :label="t('companyFields.paymentDays')">
        <Input :id="id('days')" v-model="days" inputmode="numeric" class="h-12 text-base" />
      </FormField>
    </div>
  </div>
</template>
