<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterView, useRoute } from 'vue-router'

import { useIsPhone } from '@/shared/lib/phone'
import { RouteTabs } from '@/shared/ui/route-tabs'
import { useSidebar } from '@/shared/ui/sidebar'

import { BUDGET_TABS, stripShown, tabQuery } from './lib/section-tabs'

/**
 * The frame of the Budget section (budget rework W2). Its pages «Месяц · Операции · Платежи · Отчёты» are sub-items of
 * «Бюджет» in the sidebar; where the sidebar does not show them (a phone, a sidebar folded to icons) they are the one
 * tab row over the page. A screen under a page (a category, a goal, the taxes) has no row: the top bar leads back.
 */
const { t } = useI18n()
const route = useRoute()
const tabs = computed(() => BUDGET_TABS.map((tab) => ({ name: tab.name, label: t(`budgetTabs.${tab.id}`) })))
const phone = useIsPhone()
const sidebar = useSidebar(null)
const strip = computed(() => stripShown(route.name, phone.value, sidebar?.open.value ?? false))
/** «Операции» names its own content for the tour; elsewhere the frame is the section's content. */
const contentAnchor = computed(() => (route.name === 'money-operations' ? undefined : 'section-content'))
</script>

<template>
  <div class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 @container">
    <div v-if="strip" class="min-w-0" data-budget-tabs data-tour="budget-tabs">
      <RouteTabs :tabs="tabs" :keep-query="tabQuery" :fill="phone" />
    </div>
    <div class="min-w-0" :data-tour="contentAnchor"><RouterView /></div>
  </div>
</template>
