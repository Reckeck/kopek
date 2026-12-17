<script setup lang="ts">
import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { RentMoveDialog } from '@/features/rent-move'
import { ContractPages, RelinkPayments, companyOf, contractStatus, useRentCompany, utilityHereLink } from '@/widgets/utility-list'
import { Money } from '@/entities/currency'
import { isRentedProperty } from '@/entities/store'
import { call } from '@/shared/api/ipc'
import { useContacts, useStoreTree } from '@/shared/api/queries'
import { formatDate, formatQuantity } from '@/shared/lib/format'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { Button } from '@/shared/ui/button'
import { ButtonRow } from '@/shared/ui/button-row'

import SettingsCard from '../settings/SettingsCard.vue'
import SettingsRow from '../settings/SettingsRow.vue'
import RentMoves from './RentMoves.vue'

/**
 * «Аренда» of a rented home (owner 07.12: every fact once): the one card of the rent, read-only — the rent and its day,
 * the deposit, the contract term (warm inside the reminder window, red once over), who is paid, the wallet it is paid
 * from, the address — then the contract's pages. Any row opens the one rent dialog; «Оплатить аренду» (it opens the month's bill, where the
 * rent is a line) and «Переезд» lead the card. On a rented home it replaces «Объект», the old rent card and the company callout, and offers «Указать»
 * while there is no rent; an owned home with a rent (an older vault) gets the card next to its «Объект».
 */
const props = defineProps<{ store: Store }>()
const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const utilities = useQuery({ queryKey: ['utilities'], queryFn: () => call<UtilityItem[]>('list_utility_items'), placeholderData: keepPreviousData })
const item = computed(() => utilities.data.value?.find((row) => row.active && row.property_id === props.store.id && 'housing' in row.kind) ?? null)
const terms = computed(() => (item.value && 'housing' in item.value.kind ? item.value.kind.housing : null))
const rented = computed(() => isRentedProperty(props.store.property))
const today = new Date().toISOString().slice(0, 10)
const status = computed(() => (terms.value ? contractStatus(terms.value.contract_to, terms.value.remind_days, today) : null))
const TONE = { ok: '', soon: 'text-warning', expired: 'text-destructive' } as const
const edit = () =>
  void router.replace({ query: { ...route.query, ...(item.value ? { item: item.value.id } : { item: 'new', kind: 'housing' }) } })
const moving = ref(false)
/** «Оплатить аренду»: the month sheet opens on its default month, where the rent is a line (Back closes it). */
const pay = () => void router.push(utilityHereLink({ bill: '1' }, route.query))
const day = (value: string) => formatDate(`${value}T12:00`)
const term = computed(() => {
  const from = terms.value?.contract_from
  const to = terms.value?.contract_to
  if (from && to) return `${day(from)} — ${day(to)}`
  if (to) return t('rentTerms.until', { date: day(to) })
  return from ? t('rentTerms.since', { date: day(from) }) : t('rentTerms.noTerm')
})

const contacts = useContacts()
const company = useRentCompany(() => item.value, () => props.store)
const companyName = computed(() => {
  const id = companyOf(props.store, item.value)
  return (id && contacts.data.value?.find((entry) => entry.id === id)?.name) || t('rentTerms.notSet')
})
const tree = useStoreTree()
const wallet = computed(() => {
  const id = item.value?.store_id
  return (id && flattenStoreTree(tree.data.value ?? []).find((node) => node.store.id === id)?.store.name) || t('utilities.anyStore')
})
const place = computed(() => {
  const info = props.store.property
  const area = info?.area ? `${formatQuantity(info.area, 2)} ${t('propertyCard.squareMetres')}` : ''
  return [info?.address.trim(), area].filter(Boolean).join(' · ')
})
</script>

<template>
  <SettingsCard v-if="rented || item" :title="t('rentContract.cardTitle')" data-rent-card data-tour="rent-contract">
    <template v-if="item && terms">
      <ButtonRow class="py-3">
        <Button type="button" data-rent-pay data-tour="rent-pay" @click="pay">
          {{ t('rentContract.pay') }}
        </Button>
        <Button type="button" variant="outline" data-rent-move data-tour="rent-move" @click="moving = true">{{ t('rentMove.short') }}</Button>
      </ButtonRow>
      <SettingsRow :label="t('rentTerms.rent')" data-rent-edit data-rent-row="amount" data-tour="account-property-rent" @click="edit">
        <template #value>
          <Money :amount="terms.amount" :currency="item.currency" :decimals="0" /> / {{ t('rentContract.perMonth') }} ·
          {{ t('utilityTab.day', { day: terms.due_day }) }}
        </template>
      </SettingsRow>
      <SettingsRow v-if="terms.deposit" :label="t('propertyRent.deposit')" data-rent-row="deposit" @click="edit">
        <template #value>
          <Money :amount="terms.deposit" :currency="item.currency" :decimals="0" />
          <span v-if="terms.deposit_settled" class="font-normal text-muted-foreground" data-rent-deposit-paid> · {{ t('rentTerms.depositPaid') }}</span>
        </template>
      </SettingsRow>
      <SettingsRow :label="t('rentTerms.contract')" data-rent-row="contract" @click="edit">
        <template #value>
          <span :class="status && TONE[status]" :data-contract-until="terms.contract_to ? '' : undefined" :data-contract-status="status ?? undefined">
            {{ term }}
          </span>
        </template>
      </SettingsRow>
      <SettingsRow :label="t('rentContract.company')" :value="companyName" data-rent-row="company" @click="edit" />
      <SettingsRow :label="t('rentTerms.payFrom')" :value="wallet" data-rent-row="wallet" @click="edit" />
      <SettingsRow v-if="rented && place" :label="t('property.address')" :value="place" data-rent-row="address" @click="edit" />
      <div class="grid gap-2 py-3">
        <div class="grid gap-0.5 text-sm"><RentMoves :item="item" :items="utilities.data.value ?? []" /></div>
        <ContractPages :item-id="item.id" :title="t('rentContract.viewerTitle')" />
        <RelinkPayments :count="company.unlinked.data.value ?? 0" :pending="company.relink.isPending.value" @relink="company.relink.mutate()" />
      </div>
      <RentMoveDialog v-model:open="moving" :item="item" />
    </template>
    <SettingsRow v-else :label="t('rentTerms.none')" :value="t('rentTerms.set')" data-rent-row="none" data-rent-add @click="edit" />
  </SettingsCard>
</template>
