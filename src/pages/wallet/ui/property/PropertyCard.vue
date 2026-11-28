<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { propertyKindOf } from '@/entities/store'
import { formatDate, formatQuantity } from '@/shared/lib/format'

import SettingsCard from '../settings/SettingsCard.vue'
import SettingsRow from '../settings/SettingsRow.vue'
import PropertyDialog from './PropertyDialog.vue'

/**
 * «Объект» (board 387379 / 1022904, owner Q75): what the property is and the facts of its kind, among the account's
 * settings on its page (Q68). A home and land: the kind with its area, the address, the purchase, a home's utilities
 * pay day; a car: the kind, make and model with the year, the plate, the purchase and its papers. Any row opens the
 * edit of all of them.
 */
const props = defineProps<{ store: Store }>()
const { t } = useI18n()
const editing = ref(false)

const info = computed(() => props.store.property)
const kind = computed(() => propertyKindOf(info.value?.category))
const none = computed(() => t('propertyCard.notSet'))
const kindValue = computed(() => {
  const label = t(`propertyCategory.${kind.value}`)
  const area = info.value?.area
  if (!area || (kind.value !== 'flat' && kind.value !== 'land')) return label
  const unit = kind.value === 'land' ? t('propertyCard.sotki') : t('propertyCard.squareMetres')
  return `${label} · ${formatQuantity(area, 2)} ${unit}`
})
const car = computed(() => info.value?.car ?? null)
const model = computed(() => [car.value?.model, car.value?.year].filter(Boolean).join(' · ') || none.value)
const date = (value: string | null | undefined) => (value ? formatDate(`${value}T12:00`) : none.value)
const purchaseDate = computed(() => (info.value?.purchased_at ? formatDate(`${info.value.purchased_at}T12:00`) : ''))
</script>

<template>
  <SettingsCard :title="t('propertyCard.title')" data-account-property data-tour="account-property">
    <SettingsRow :label="t('propertyCard.kind')" :value="kindValue" data-property-row="kind" @click="editing = true" />
    <template v-if="kind === 'car'">
      <SettingsRow :label="t('car.model')" :value="model" data-property-row="model" @click="editing = true" />
      <SettingsRow :label="t('car.plate')" :value="car?.plate || none" @click="editing = true" />
    </template>
    <SettingsRow v-else :label="t('property.address')" :value="info?.address || none" data-property-row="address" @click="editing = true" />
    <SettingsRow :label="t('propertyCard.purchase')" :value="none" data-property-row="purchase" @click="editing = true">
      <template v-if="info?.purchase_price || purchaseDate" #value>
        <template v-if="purchaseDate">{{ purchaseDate }}</template>
        <template v-if="purchaseDate && info?.purchase_price"> · </template>
        <Money v-if="info?.purchase_price" :amount="info.purchase_price" :currency="info.currency" :decimals="0" />
      </template>
    </SettingsRow>
    <SettingsRow
      v-if="kind === 'flat'"
      :label="t('utilities.payDay')"
      :value="info?.utilities_pay_day ? t('utilityTab.day', { day: info.utilities_pay_day }) : none"
      @click="editing = true"
    />
    <template v-if="kind === 'car'">
      <SettingsRow :label="t('car.osagoUntil')" :value="date(car?.osago_until)" @click="editing = true" />
      <SettingsRow :label="t('car.kaskoUntil')" :value="date(car?.kasko_until)" @click="editing = true" />
    </template>
    <PropertyDialog v-model:open="editing" :store="props.store" />
  </SettingsCard>
</template>
