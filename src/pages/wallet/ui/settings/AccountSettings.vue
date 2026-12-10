<script setup lang="ts">
import { computed, ref } from 'vue'

import { AccountAutomations } from '@/widgets/automation-list'
import { isRentedProperty, takesDepositTerms } from '@/entities/store'

import TermsCard from '../deposit/TermsCard.vue'
import PropertyCard from '../property/PropertyCard.vue'
import RentCard from '../property/RentCard.vue'
import ValuationsCard from '../property/ValuationsCard.vue'
import AccountingCard from './AccountingCard.vue'
import { canPay } from '@/shared/lib/paying-kinds'
import CashbackCard from './CashbackCard.vue'
import ForeignSpendCard from './ForeignSpendCard.vue'
import ChangeDialog from './ChangeDialog.vue'
import DangerCard from './DangerCard.vue'
import ExchangeCard from './ExchangeCard.vue'
import GeneralCard from './GeneralCard.vue'
import LoanTermsCard from './LoanTermsCard.vue'
import LoyaltyCard from './LoyaltyCard.vue'

/**
 * The account's settings on its own page (owner Q68, 29.11: «О счёте» and its «Изменить» led to one sheet, so the
 * settings themselves took its place) — a property's «Объект» (Q75) and «Оценка», «Общее», «Биржа» of an exchange wallet
 * (Bybit key and import), «Условия» of a savings account, deposit or ПДС (Q69) and of a loan (accounts-rework W6), «Учёт»,
 * «Кэшбэк» of a bank account (receipt-tax-cashback M2), the account's «Автоматизации» (Q103),
 * «Опасная зона» (mockup «10 Accounts»: boards 1025421 desktop, 389596 phone), stacked in the one column.
 */
const props = defineProps<{ overview: StoreOverview }>()
const store = computed(() => props.overview.store)
const changeOpen = ref(false)
const property = computed(() => store.value.kind === 'property' && !store.value.parent_id)
/** A rented home (owner 07.12): its one «Аренда» card says what «Объект» said, and nothing of «Учёт» applies to it. */
const rented = computed(() => property.value && isRentedProperty(store.value.property))
</script>

<template>
  <div class="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6" data-account-settings>
    <PropertyCard v-if="property && !rented" :store="store" />
    <ValuationsCard v-if="property && !rented" :store="store" />
    <RentCard v-if="property" :store="store" />
    <GeneralCard :overview="props.overview" />
    <ExchangeCard v-if="store.kind === 'exchange' && !store.parent_id" :store-id="store.id" />
    <LoyaltyCard v-if="store.kind === 'loyalty'" :store="store" />
    <LoanTermsCard v-if="store.kind === 'liability'" :store="store" />
    <TermsCard v-if="takesDepositTerms(store)" :store="store" />
    <AccountingCard v-if="!rented" :store="store" :overview="props.overview" />
    <CashbackCard v-if="canPay(store.kind)" :store="store" />
    <ForeignSpendCard v-if="canPay(store.kind)" :store="store" />
    <AccountAutomations :account-id="store.id" />
    <DangerCard :overview="props.overview" @change="changeOpen = true" />
    <ChangeDialog v-model:open="changeOpen" :store="store" :tx-count="props.overview.tx_count" />
  </div>
</template>
