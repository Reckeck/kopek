<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { ContactPicker } from '@/features/contact-select'
import { ItemRow, REMIND_DAYS_CHOICES, type UtilityForm } from '@/features/utility-edit'
import { Button } from '@/shared/ui/button'
import { DateTimePicker } from '@/shared/ui/date-time-picker'
import { OptionPicker } from '@/shared/ui/option-picker'

import { useRentCompany } from '../model/use-rent-company'
import ContractPages from './ContractPages.vue'
import RelinkPayments from './RelinkPayments.vue'

/**
 * The contract of a rent (mockup 3): the term, how many days before its end to remind, the company paid (picked, or
 * made in one tap from the home's name), the pages of the contract and — once a company is linked — the past payments
 * that can still be pointed at it. The pages need a saved item to attach to.
 */
const { t } = useI18n()
const props = defineProps<{ state: UtilityForm }>()
const { contractFrom, contractTo, remindDays, contactId, item, propertyName, form } = props.state
const company = useRentCompany(item)
const remindOptions = computed(() => REMIND_DAYS_CHOICES.map((days) => ({ value: String(days), label: t('rentContract.daysBefore', { count: days }) })))
const linkedBefore = computed(() => Boolean(item.value && 'housing' in item.value.kind && item.value.kind.housing.contact_id))

async function createCompany() {
  const created = await company.create.mutateAsync(propertyName.value.trim() || t('rentContract.defaultCompany'))
  contactId.value = created.id
}
</script>

<template>
  <ItemRow for="utility-contract-from" :label="t('rentContract.from')">
    <DateTimePicker id="utility-contract-from" v-model="contractFrom" mode="date" :placeholder="t('rentContract.notSet')" class="w-44" />
  </ItemRow>
  <ItemRow for="utility-contract-to" :label="t('rentContract.to')" :error="form.error('contractTo')">
    <DateTimePicker id="utility-contract-to" v-model="contractTo" mode="date" :placeholder="t('rentContract.notSet')" :invalid="Boolean(form.error('contractTo'))" class="w-44" />
  </ItemRow>
  <ItemRow for="utility-remind" :label="t('rentContract.remind')" :info="t('rentContract.remindInfo')">
    <OptionPicker id="utility-remind" v-model="remindDays" :title="t('rentContract.remind')" :options="remindOptions" class="h-9 w-48" />
  </ItemRow>
  <ItemRow for="utility-company" :label="t('rentContract.company')" :info="t('rentContract.companyInfo')">
    <div class="w-48"><ContactPicker id="utility-company" v-model="contactId" /></div>
  </ItemRow>
  <div v-if="!contactId" class="grid pb-2 pt-2">
    <Button type="button" variant="outline" class="h-11" :loading="company.create.isPending.value" data-rent-company-create @click="createCompany">
      {{ t('rentContract.createNamed', { name: propertyName }) }}
    </Button>
  </div>
  <div v-if="item && linkedBefore" class="grid pt-2">
    <RelinkPayments :count="company.unlinked.data.value ?? 0" :pending="company.relink.isPending.value" @relink="company.relink.mutate()" />
  </div>
  <div class="grid gap-1 pt-3">
    <span class="text-body text-muted-foreground">{{ t('rentContract.pages') }}</span>
    <ContractPages :item-id="item?.id" :title="t('rentContract.viewerTitle')" />
  </div>
</template>
