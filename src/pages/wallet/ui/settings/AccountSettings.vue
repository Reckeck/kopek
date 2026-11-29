<script setup lang="ts">
import { computed, ref } from 'vue'

import { takesDepositTerms } from '@/entities/store'

import AccountAutomationsCard from '../automations/AccountAutomationsCard.vue'
import TermsCard from '../deposit/TermsCard.vue'
import PropertyCard from '../property/PropertyCard.vue'
import AccountingCard from './AccountingCard.vue'
import ChangeDialog from './ChangeDialog.vue'
import DangerCard from './DangerCard.vue'
import GeneralCard from './GeneralCard.vue'

/**
 * The account's settings on its own page (owner Q68, 29.11: «О счёте» and its «Изменить» led to one sheet, so the
 * settings themselves took its place) — a property's «Объект» (Q75), «Общее», «Условия» of a savings account, deposit
 * or ПДС (Q69), «Учёт», the account's «Автоматизации» (Q103), «Опасная зона» (mockup «10 Accounts»: boards 1025421 desktop, 389596 phone), stacked in the one column.
 */
const props = defineProps<{ overview: StoreOverview }>()
const store = computed(() => props.overview.store)
const changeOpen = ref(false)
</script>

<template>
  <div class="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6" data-account-settings>
    <PropertyCard v-if="store.kind === 'property' && !store.parent_id" :store="store" />
    <GeneralCard :overview="props.overview" @change="changeOpen = true" />
    <TermsCard v-if="takesDepositTerms(store)" :store="store" />
    <AccountingCard :store="store" :overview="props.overview" />
    <AccountAutomationsCard :account-id="store.id" />
    <DangerCard :overview="props.overview" @change="changeOpen = true" />
    <ChangeDialog v-model:open="changeOpen" :store="store" :tx-count="props.overview.tx_count" />
  </div>
</template>
