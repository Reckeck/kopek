<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { Tabs } from '@/shared/ui/tabs'

import ContactsList from './ContactsList.vue'
import PeopleHome from './PeopleHome.vue'

/**
 * «Люди» as one page (owner, 27.11, Q33): «Балансы» — who owes whom, the events and the debts — and «Контакты», the
 * whole contact table with its chips and panel (`?view=contacts`; the old `/contacts/list` and `/contacts/debts` are
 * gone). A view starts clean: the other view's picked contact or filter stays behind.
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const VIEWS = ['balances', 'contacts'] as const
const view = computed({
  get: () => (route.query.view === 'contacts' ? 'contacts' : 'balances'),
  set: (next: string) => void router.replace({ query: next === 'contacts' ? { view: next } : {} }),
})
const tabs = computed(() => VIEWS.map((value) => ({ value, label: t(`fewerPages.people.${value}`) })))
</script>

<template>
  <div class="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6" data-people-page>
    <Tabs v-model="view" :tabs="tabs" data-tour="people-views" />
    <ContactsList v-if="view === 'contacts'" />
    <PeopleHome v-else />
  </div>
</template>
