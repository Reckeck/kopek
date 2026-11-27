<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute } from 'vue-router'

import { UtilityMonthsCard } from '@/widgets/utility-stats'
import { UtilityBillCard, UtilityFixedCard, UtilityMetersCard, useUtilityProperty, utilityLink } from '@/widgets/utility-list'
import { Button } from '@/shared/ui/button'
import { EmptyState } from '@/shared/ui/empty-state'
import { PageColumn } from '@/shared/ui/page-container'

import UtilitySheets from './UtilitySheets.vue'

/**
 * «Коммунальные» (boards 482279, 1029216): the month's bill with «Показания» and «Оплатить», the meters, the items
 * without a meter and the months chart, in one reading column (owner, 27.11). One property at a time (`?property=`).
 */
const { t } = useI18n()
const route = useRoute()
const asked = computed(() => (typeof route.query.property === 'string' ? route.query.property : undefined))
const { property, anyProperty, pending } = useUtilityProperty(asked)
const propertyId = computed(() => property.value?.id ?? anyProperty.value?.id ?? '')
/** The empty page's first step: a new item on the property there is, else the property itself first. */
const firstStep = computed(() =>
  anyProperty.value
    ? { to: utilityLink({ item: 'new' }), label: t('utilitiesScreen.empty.add') }
    : { to: { name: 'money-wealth' }, label: t('utilitiesScreen.empty.property') },
)
</script>

<template>
  <PageColumn data-utilities-page>
    <EmptyState v-if="!pending && !property" :title="t('utilitiesScreen.empty.title')" :description="t('utilitiesScreen.empty.text')">
      <Button as-child>
        <RouterLink :to="firstStep.to">{{ firstStep.label }}</RouterLink>
      </Button>
    </EmptyState>
    <template v-else>
      <UtilityBillCard :property-id="asked" data-tour="utilities-bill" />
      <UtilityMetersCard :property-id="asked" data-tour="utilities-meters" />
      <UtilityFixedCard :property-id="asked" />
      <UtilityMonthsCard :property-id="propertyId || undefined" />
    </template>
    <UtilitySheets v-if="propertyId" :property-id="propertyId" />
  </PageColumn>
</template>
