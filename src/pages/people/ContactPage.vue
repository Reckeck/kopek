<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'

import { ContactEditor } from '@/features/contact-edit'
import { PageColumn } from '@/shared/ui/page-container'
import { TxCardHost } from '@/widgets/tx-card'

import { useContactDebt } from './model/use-contact-debt'
import CompanyCards from './ui/CompanyCards.vue'
import ContactHero from './ui/ContactHero.vue'
import DebtDialog from './ui/DebtDialog.vue'
import DuplicateNotice from './ui/DuplicateNotice.vue'
import ContactHistory from './ui/ContactHistory.vue'
import ContactRequisites from './ui/ContactRequisites.vue'
import ContactStats from './ui/ContactStats.vue'
import ContactTurnover from './ui/ContactTurnover.vue'
import ContactDocuments from './ui/ContactDocuments.vue'
import RemindDialog from './ui/RemindDialog.vue'
import SettleDebtDialog from './ui/SettleDebtDialog.vue'

/**
 * A person (phone 858478, desktop 1013767) or a company (860507 / 1015558): «Похоже на …» when it has a look-alike,
 * the debt with its month chart, «Записать возврат» and «Напомнить», the totals of all time, the last operations; a
 * company then its requisites, «Для договоров и отправки» and «По умолчанию в документах»; the saved accounts
 * («Изменить» opens the contact editor). One reading column on a desktop too (owner 27.11).
 */
const route = useRoute()
const id = computed(() => String(route.params.id ?? ''))
const debt = useContactDebt(id)
const profile = computed(() => (debt.contact.value?.kind === 'company' ? (debt.contact.value.company ?? null) : null))
/** A company shows its saved accounts only when it has some: its requisites card says the rest. */
const accounts = computed(() => !profile.value || (debt.contact.value?.accounts ?? []).some((account) => account.active))
const remind = ref(false)
const settle = ref(false)
const lend = ref(false)
const editing = ref(false)
</script>

<template>
  <PageColumn data-contact-page>
    <DuplicateNotice :contact-id="id" />
    <ContactHero :debt="debt" chart @remind="remind = true" @settle="settle = true" @lend="lend = true" />
    <ContactStats :debt="debt" />
    <ContactTurnover :contact-id="id" />
    <ContactHistory :debt="debt" />
    <CompanyCards v-if="profile && debt.contact.value" :contact="debt.contact.value" :profile="profile" @edit="editing = true" />
    <ContactDocuments v-if="profile" :contact-id="id" />
    <ContactRequisites v-if="accounts" :debt="debt" @edit="editing = true" />
    <RemindDialog v-model:open="remind" :debt="debt" />
    <SettleDebtDialog v-model:open="settle" :debt="debt" />
    <DebtDialog v-model:open="lend" :person="id" />
    <ContactEditor v-model:open="editing" :contact="debt.contact.value" />
    <template #panel><TxCardHost /></template>
  </PageColumn>
</template>
