<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { propertyFieldsOf, propertyKindOf } from '@/entities/store'
import { openEntity } from '@/shared/lib/entity-link'
import { formatDate } from '@/shared/lib/format'

import { type PropertyFact, propertyFactsOf, propertyFactValue } from '../../lib/property-fact'
import { usePropertyValues } from '../../model/use-property-values'
import SettingsCard from '../settings/SettingsCard.vue'
import SettingsRow from '../settings/SettingsRow.vue'
import PropertyFactDialog from './PropertyFactDialog.vue'

/**
 * «Объект» (board 387379 / 1022904, owner Q75; 07.12): the facts of an owned property among the account's settings on
 * its page (Q68), each row with its own editor. A home: the address, the area, the utilities pay day; land: the
 * address and the area; a car: make and model with the year, the plate and КАСКО (ОСАГО lives in «Скоро»). Then the
 * purchase: its operation's card (Q94), or the price and day of one that has none. The kind is said by the header and
 * changed from «Общее»; the valuations have the card «Оценка».
 */
const props = defineProps<{ store: Store }>()
const { t } = useI18n()

const info = computed(() => props.store.property)
const fields = computed(() => propertyFieldsOf(propertyKindOf(info.value?.category), Boolean(info.value?.rented)))
const LABELS: Record<PropertyFact, string> = {
  address: 'property.address',
  area: 'property.area',
  payDay: 'utilities.payDay',
  model: 'car.model',
  plate: 'car.plate',
  kasko: 'car.kaskoUntil',
  purchase: 'propertyCard.purchase',
}
const words = computed(() => ({
  squareMetres: t('propertyCard.squareMetres'),
  sotki: t('propertyCard.sotki'),
  day: (day: number) => t('utilityTab.day', { day }),
}))
const rows = computed(() =>
  propertyFactsOf(info.value).map((fact) => ({
    fact,
    label: t(LABELS[fact]),
    value: propertyFactValue(fact, info.value, words.value) || t('propertyCard.notSet'),
  })),
)
const editing = ref<PropertyFact>('address')
const open = ref(false)
function edit(fact: PropertyFact) {
  editing.value = fact
  open.value = true
}

const { bought } = usePropertyValues(() => props.store.id)
const purchaseDate = computed(() => (info.value?.purchased_at ? formatDate(`${info.value.purchased_at}T12:00`) : ''))
/** A price of 0 is no purchase (Q94): no operation was made. */
const price = computed(() => (Number(info.value?.purchase_price ?? 0) > 0 ? info.value?.purchase_price : null))
/** No row without a purchase (Q94); the price of one is then typed in «Вид» of «Общее». */
const hasPurchase = computed(() => fields.value.purchase && (!!bought.value || !!price.value || !!purchaseDate.value))
/** Q94: the purchase is its operation — the row leads to its card; one without an operation is edited here. */
function openPurchase() {
  const txId = bought.value?.tx_id
  if (txId) openEntity({ kind: 'tx', id: txId })
  else edit('purchase')
}
</script>

<template>
  <SettingsCard :title="t('propertyCard.title')" data-account-property data-tour="account-property">
    <SettingsRow v-for="row in rows" :key="row.fact" :label="row.label" :value="row.value" :data-property-row="row.fact" @click="edit(row.fact)" />
    <SettingsRow
      v-if="hasPurchase"
      :label="t('propertyCard.purchase')"
      :value="t('propertyCard.notSet')"
      data-property-row="purchase"
      data-tour="account-property-purchase"
      :data-purchase-tx="bought?.tx_id ?? undefined"
      @click="openPurchase"
    >
      <template v-if="bought" #value>
        {{ formatDate(`${bought.date}T12:00`) }} ·
        <Money :amount="bought.unit_price" :currency="bought.currency" :decimals="0" />
      </template>
      <template v-else-if="purchaseDate || price" #value>
        <template v-if="purchaseDate">{{ purchaseDate }}</template>
        <template v-if="purchaseDate && price"> · </template>
        <Money v-if="price" :amount="price" :currency="info?.currency ?? ''" :decimals="0" />
      </template>
    </SettingsRow>
    <PropertyFactDialog v-model:open="open" :store="props.store" :fact="editing" />
  </SettingsCard>
</template>
