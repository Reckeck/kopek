<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute } from 'vue-router'

import { UtilityMonthsCard } from '@/widgets/utility-stats'
import { UtilityBillCard, UtilityFixedCard, UtilityMetersCard, useUtilityProperty, utilityLink } from '@/widgets/utility-list'
import { Button } from '@/shared/ui/button'
import { EmptyState } from '@/shared/ui/empty-state'

import UtilitySheets from './UtilitySheets.vue'

/**
 * «Коммунальные» (boards 482279, 1029216): the month's bill with «Показания» and «Оплатить», the meters, the items
 * without a meter and the months chart; on a desktop in two columns. One property at a time (`?property=`).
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
    : { to: { name: 'stores' }, label: t('utilitiesScreen.empty.property') },
)
</script>

<template>
  <div class="grid gap-4" data-utilities-page>
    <EmptyState v-if="!pending && !property" :title="t('utilitiesScreen.empty.title')" :description="t('utilitiesScreen.empty.text')">
      <Button as-child>
        <RouterLink :to="firstStep.to">{{ firstStep.label }}</RouterLink>
      </Button>
    </EmptyState>
    <div v-else class="grid items-start gap-4 md:grid-cols-2 md:gap-6">
      <div class="grid min-w-0 gap-4 md:gap-6">
        <UtilityBillCard :property-id="asked" data-tour="utilities-bill" />
        <UtilityMetersCard :property-id="asked" data-tour="utilities-meters" />
      </div>
      <div class="grid min-w-0 gap-4 md:gap-6">
        <UtilityFixedCard :property-id="asked" />
        <UtilityMonthsCard :property-id="propertyId || undefined" />
      </div>
    </div>
    <UtilitySheets v-if="propertyId" :property-id="propertyId" />
  </div>
</template>
