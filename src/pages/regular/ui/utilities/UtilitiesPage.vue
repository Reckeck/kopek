<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute } from 'vue-router'

import { ArchivedHomes, UtilityBillCard, UtilitySheets, useUtilityProperty } from '@/widgets/utility-list'
import { Button } from '@/shared/ui/button'
import { EmptyState } from '@/shared/ui/empty-state'
import { PageColumn } from '@/shared/ui/page-container'

/**
 * «Коммунальные» (boards 482279, 1029216) as the overview of every home (owner Q74, 29.11: «коммунальные далеко от
 * объекта»): one block per property with its month's bill, «Показания», «Оплатить» and «Открыть объект ›» — the
 * meters, the items without a meter and the months chart live on the property's own page. The sheets still open
 * here for the property in the address (`?property=`), so older links keep working. Items of an archived property
 * wait under «В архиве» instead of vanishing, so the empty state shows only when there are none at all.
 */
const { t } = useI18n()
const route = useRoute()
const asked = computed(() => (typeof route.query.property === 'string' ? route.query.property : undefined))
const { properties, property, anyProperty, archivedHomes, pending } = useUtilityProperty(asked)
const propertyId = computed(() => property.value?.id ?? anyProperty.value?.id ?? '')
/** The empty page's first step: a new item on the home's own page, else the property itself first. */
const firstStep = computed(() =>
  anyProperty.value
    ? { to: { name: 'wallet', params: { id: anyProperty.value.id }, query: { item: 'new' } }, label: t('utilitiesScreen.empty.add') }
    : { to: { name: 'money-wealth' }, label: t('utilitiesScreen.empty.property') },
)
</script>

<template>
  <PageColumn data-utilities-page>
    <EmptyState v-if="!pending && !property && !archivedHomes.length" :title="t('utilitiesScreen.empty.title')" :description="t('utilitiesScreen.empty.text')">
      <Button as-child>
        <RouterLink :to="firstStep.to">{{ firstStep.label }}</RouterLink>
      </Button>
    </EmptyState>
    <section v-if="pending" class="h-43 rounded-xl border border-border bg-card" aria-hidden="true" />
    <div v-if="properties.length" class="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6" data-tour="utilities-bill">
      <UtilityBillCard v-for="home in properties" :key="home.id" :property-id="home.id" open-property />
    </div>
    <ArchivedHomes v-if="archivedHomes.length" :homes="archivedHomes" />
    <UtilitySheets v-if="propertyId" :property-id="propertyId" />
  </PageColumn>
</template>
