<script setup lang="ts">
import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { RevalueDialog } from '@/features/property-revalue'
import { Money } from '@/entities/currency'
import { propertyFieldsOf, propertyKindOf } from '@/entities/store'
import { call } from '@/shared/api/ipc'
import { openEntity } from '@/shared/lib/entity-link'
import { formatDate, formatQuantity } from '@/shared/lib/format'

import SettingsCard from '../settings/SettingsCard.vue'
import SettingsRow from '../settings/SettingsRow.vue'
import PropertyDialog from './PropertyDialog.vue'

/**
 * «Объект» (board 387379 / 1022904, owner Q75): what the property is and the facts of its kind, among the account's
 * settings on its page (Q68). A home and land: the kind with its area, the address, the purchase, a home's utilities
 * pay day; a car: the kind, make and model with the year, the plate, the purchase and its papers. Any row opens the
 * edit of all of them. A rented home (Q100) shows «Аренда» — a link to add its rent as a utilities item — in place of
 * the purchase; «Другое» has no address row.
 */
const props = defineProps<{ store: Store }>()
const { t } = useI18n()
const editing = ref(false)

const info = computed(() => props.store.property)
const kind = computed(() => propertyKindOf(info.value?.category))
const fields = computed(() => propertyFieldsOf(kind.value, Boolean(info.value?.rented)))
const route = useRoute()
const router = useRouter()
/**
 * The rent is a utilities item of the home (`housing`: amount, day and its regular payment) on this page (Q100b): none
 * yet — the row adds one with «Аренда» picked; once there — the row shows it («45 000 ₽ · 5-го») and opens it.
 */
const utilities = useQuery({ queryKey: ['utilities'], queryFn: () => call<UtilityItem[]>('list_utility_items'), placeholderData: keepPreviousData })
const rentItem = computed(
  () => utilities.data.value?.find((row) => row.active && row.property_id === props.store.id && 'housing' in row.kind) ?? null,
)
const rentTerms = computed(() => (rentItem.value && 'housing' in rentItem.value.kind ? rentItem.value.kind.housing : null))
const openRent = () =>
  void router.replace({ query: { ...route.query, ...(rentItem.value ? { item: rentItem.value.id } : { item: 'new', kind: 'housing' }) } })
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
/** Q94: the purchase is its operation — the row leads to its card, where the price and the day are edited. */
const values = useQuery({
  queryKey: computed(() => ['store', props.store.id, 'property-values']),
  queryFn: () => call<PropertyValue[]>('property_valuations', { storeId: props.store.id }),
  placeholderData: keepPreviousData,
})
/** The valuation history (board «Revalue»): the newest three, each with its «Заметка»; a row opens «Новая оценка». */
const history = computed(() =>
  [...(values.data.value?.[0]?.valuations ?? [])].sort((left, right) => right.date.localeCompare(left.date)).slice(0, 3),
)
const revalueOpen = ref(false)
const bought = computed(() => values.data.value?.find((row) => row.purchase?.tx_id)?.purchase ?? null)
/** A price of 0 is no purchase (Q94): no operation was made, so there is no row. */
const price = computed(() => (Number(info.value?.purchase_price ?? 0) > 0 ? info.value?.purchase_price : null))
const hasPurchase = computed(() => fields.value.purchase && (!!bought.value || !!price.value || !!purchaseDate.value))
function openPurchase() {
  const txId = bought.value?.tx_id
  if (txId) openEntity({ kind: 'tx', id: txId })
  else editing.value = true
}
</script>

<template>
  <SettingsCard :title="t('propertyCard.title')" data-account-property data-tour="account-property">
    <SettingsRow :label="t('propertyCard.kind')" :value="kindValue" data-property-row="kind" @click="editing = true" />
    <template v-if="kind === 'car'">
      <SettingsRow :label="t('car.model')" :value="model" data-property-row="model" @click="editing = true" />
      <SettingsRow :label="t('car.plate')" :value="car?.plate || none" @click="editing = true" />
    </template>
    <SettingsRow v-if="fields.address" :label="t('property.address')" :value="info?.address || none" data-property-row="address" @click="editing = true" />
    <SettingsRow
      v-if="!fields.purchase"
      :label="t('propertyRent.toggle')"
      :value="t('propertyRent.addPayment')"
      data-property-row="rented"
      :data-rent-item="rentItem?.id"
      data-tour="account-property-rent"
      @click="openRent"
    >
      <template v-if="rentItem && rentTerms" #value>
        <Money :amount="rentTerms.amount" :currency="rentItem.currency" :decimals="0" /> · {{ t('utilityTab.day', { day: rentTerms.due_day }) }}
      </template>
    </SettingsRow>
    <SettingsRow
      v-if="hasPurchase"
      :label="t('propertyCard.purchase')"
      :value="none"
      data-property-row="purchase"
      data-tour="account-property-purchase"
      :data-purchase-tx="bought?.tx_id ?? undefined"
      @click="openPurchase"
    >
      <template v-if="bought" #value>
        {{ formatDate(`${bought.date}T12:00`) }} ·
        <Money :amount="bought.unit_price" :currency="bought.currency" :decimals="0" />
      </template>
      <template v-else #value>
        <template v-if="purchaseDate">{{ purchaseDate }}</template>
        <template v-if="purchaseDate && price"> · </template>
        <Money v-if="price" :amount="price" :currency="info?.currency ?? ''" :decimals="0" />
      </template>
    </SettingsRow>
    <SettingsRow
      v-for="row in history"
      :key="row.id"
      :label="t('revalue.historyRow', { date: formatDate(`${row.date}T12:00`) })"
      data-property-row="valuation"
      @click="revalueOpen = true"
    >
      <template #value>
        <Money :amount="row.unit_price" :currency="row.currency" :decimals="0" />
        <span v-if="row.note" data-valuation-note> · {{ row.note }}</span>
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
    <RevalueDialog v-model:open="revalueOpen" :store-id="props.store.id" />
    <PropertyDialog v-model:open="editing" :store="props.store" :purchase-tx="bought?.tx_id" />
  </SettingsCard>
</template>
