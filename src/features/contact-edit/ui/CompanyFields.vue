<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { useRequisiteFields } from '@/shared/api/contact-queries'
import { DateTimePicker } from '@/shared/ui/date-time-picker'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import { fieldValue, requisiteLabelKey, setOf, withField } from '../lib/company-fields'
import { filledRequisites } from '../lib/requisites-lookup'
import CountryPicker from './CountryPicker.vue'
import RequisitesLookup from './RequisitesLookup.vue'

/**
 * «Компания / ИП» in the contact editor (boards 859394 / 1014378, fields by country 860282 / 1015319): the roles
 * «Клиент» / «Поставщик», the country, then the requisites its set asks for (`get_requisite_fields`; a red `*` on what a
 * client or supplier needs), the bank's name, and «Действует с» when filled requisites change (owner 27.11: today by
 * default, may be cleared). Errors from `check_contact` stand under their field (rule 13).
 */
const company = defineModel<CompanyDraft>({ required: true })
const props = defineProps<{ problems: Partial<Record<RequisiteField, string>>; dated: boolean }>()
const emit = defineEmits<{ edited: [field: RequisiteField]; named: [name: string] }>()
const { t } = useI18n()
const fieldSet = useRequisiteFields(() => company.value.requisites.country)
const set = computed(() => setOf(company.value.requisites.country))
const fields = computed(() => (fieldSet.data.value?.fields ?? []).filter((spec) => spec.field !== 'country'))
const withRole = computed(() => company.value.client || company.value.supplier)
const BANK = ['account', 'iban', 'bic', 'swift', 'correspondent_account', 'beneficiary_code']
const hasBank = computed(() => fields.value.some((spec) => BANK.includes(spec.field)))

const roles = computed(() => [company.value.client && 'client', company.value.supplier && 'supplier'].filter(Boolean) as string[])
function pickRoles(value: unknown) {
  const picked = Array.isArray(value) ? value : []
  company.value = { ...company.value, client: picked.includes('client'), supplier: picked.includes('supplier') }
}
const country = computed({
  get: () => company.value.requisites.country,
  set: (code: string) => {
    company.value = { ...company.value, requisites: { ...company.value.requisites, country: code } }
    emit('edited', 'country')
  },
})
function setField(field: RequisiteField, value: string | number) {
  company.value = { ...company.value, requisites: withField(company.value.requisites, field, String(value)) }
  emit('edited', field)
}
const bankName = computed({
  get: () => company.value.requisites.bank.bank_name,
  set: (value: string) => {
    const requisites = company.value.requisites
    company.value = { ...company.value, requisites: { ...requisites, bank: { ...requisites.bank, bank_name: value } } }
  },
})
const from = computed({
  get: () => company.value.changes_from ?? '',
  set: (value: string | null) => {
    company.value = { ...company.value, changes_from: value || undefined }
    emit('edited', 'requisites_from')
  },
})
const id = (field: string) => `contact-company-${field}`
/** A registry's answer over the form (T150): the user still checks and saves it. */
function found(result: RequisitesFound) {
  company.value = { ...company.value, requisites: filledRequisites(company.value.requisites, result.requisites) }
  emit('edited', 'tax_id')
  if (result.name) emit('named', result.name)
}
</script>

<template>
  <div class="grid gap-1" data-contact-company>
    <ToggleGroup
      type="multiple"
      variant="chip"
      :spacing="2"
      class="justify-start py-2"
      :model-value="roles"
      :aria-label="t('companyFields.roles')"
      data-contact-roles
      @update:model-value="pickRoles"
    >
      <ToggleGroupItem v-for="role in ['client', 'supplier']" :key="role" :value="role" class="h-9 px-3 text-sm" :data-contact-role="role">
        {{ t(`companyFields.role.${role}`) }}
      </ToggleGroupItem>
    </ToggleGroup>
    <CountryPicker v-model="country" :invalid="Boolean(props.problems.country)" />
    <p v-if="props.problems.country" class="pt-1 text-xs text-destructive" data-invalid>{{ props.problems.country }}</p>
    <div class="grid grid-cols-2 gap-x-2 gap-y-2 pt-2">
      <template v-for="spec in fields" :key="spec.field">
      <FormField
        :for="id(spec.field)"
        :class="spec.field === 'legal_address' || spec.field === 'tax_id' ? 'col-span-2' : 'col-span-2 @sm:col-span-1'"
        :label="t(requisiteLabelKey(spec.field, set))"
        :required="spec.required && withRole"
        :error="props.problems[spec.field]"
      >
        <Input
          :id="id(spec.field)"
          :model-value="fieldValue(company.requisites, spec.field)"
          class="h-12 text-base"
          autocomplete="off"
          :data-contact-field="spec.field"
          @update:model-value="setField(spec.field, $event)"
        />
      </FormField>
      <RequisitesLookup
        v-if="spec.field === 'tax_id'"
        :set="set"
        :tax-id="company.requisites.tax_id"
        :country="company.requisites.country"
        @found="found"
      />
      </template>
      <FormField v-if="hasBank" :for="id('bank')" class="col-span-2" :label="t('companyFields.field.bank_name')">
        <Input :id="id('bank')" v-model="bankName" class="h-12 text-base" autocomplete="off" data-contact-field="bank_name" />
      </FormField>
    </div>
    <template v-if="props.dated">
      <DateTimePicker
        :id="id('from')"
        v-model="from"
        mode="date"
        class="border-b border-border"
        :row-label="t('companyFields.validFrom')"
        :placeholder="t('companyFields.validFromAlways')"
        :invalid="Boolean(props.problems.requisites_from)"
        data-contact-valid-from
      />
      <p v-if="props.problems.requisites_from" class="pt-1 text-xs text-destructive">{{ props.problems.requisites_from }}</p>
      <p class="pt-1 text-xs text-muted-foreground">{{ t('companyFields.validFromHint') }}</p>
    </template>
  </div>
</template>
