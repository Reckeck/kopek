<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { Tabs } from '@/shared/ui/tabs'

import ContactsList from './ContactsList.vue'
import PeopleHome from './PeopleHome.vue'

/**
 * «Люди» as one page (owner, 27.11, Q33): «Контакты», the whole contact table with its chips and panel (the first tab and the
 * default, 26.12), and «Балансы» — who owes whom, the events and the debts (`?view=balances`; the old `/contacts/list`
 * and `/contacts/debts` are gone). A view starts clean: the other view's picked contact or filter stays behind.
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const VIEWS = ['contacts', 'balances'] as const
const view = computed({
  get: () => (route.query.view === 'balances' ? 'balances' : 'contacts'),
  set: (next: string) => void router.replace({ query: next === 'balances' ? { view: next } : {} }),
})
const tabs = computed(() => VIEWS.map((value) => ({ value, label: t(`fewerPages.people.${value}`) })))
</script>

<template>
  <div class="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6" data-people-page>
    <Tabs v-model="view" :tabs="tabs" data-tour="people-views" />
    <PeopleHome v-if="view === 'balances'" />
    <ContactsList v-else />
  </div>
</template>
