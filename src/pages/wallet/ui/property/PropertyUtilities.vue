<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute } from 'vue-router'
import { Zap } from 'lucide-vue-next'

import { UtilityMonthsCard } from '@/widgets/utility-stats'
import { UtilityMonthBlock, UtilitySheets, useUtilityProperty, utilityHereLink } from '@/widgets/utility-list'
import { Button } from '@/shared/ui/button'
import { EmptyState } from '@/shared/ui/empty-state'

/**
 * A home's utilities on its own page (owner Q74, 29.11: «коммунальные далеко от объекта»): the months strip with a
 * status row per item («✓ оплачено», «к оплате», «нет показаний», U2) and the months chart, their sheets
 * opening over this page. Without items: «Добавить коммунальные».
 */
const props = defineProps<{ storeId: string }>()
const { t } = useI18n()
const route = useRoute()
const { properties, pending } = useUtilityProperty(() => props.storeId)
const hasItems = computed(() => properties.value.some((store) => store.id === props.storeId))
</script>

<template>
  <section v-if="pending" class="h-43 rounded-xl bg-warning-soft" aria-hidden="true" />
  <div v-else-if="hasItems" class="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6" data-property-utilities data-tour="account-utilities">
    <UtilityMonthBlock :key="props.storeId" :property-id="props.storeId" data-tour="utilities-month" />
    <UtilityMonthsCard :property-id="props.storeId" />
  </div>
  <EmptyState
    v-else
    :icon="Zap"
    :title="t('propertyUtilities.emptyTitle')"
    :description="t('propertyUtilities.emptyText')"
    data-property-utilities-empty
    data-tour="account-utilities"
  >
    <Button as-child>
      <RouterLink :to="utilityHereLink({ item: 'new' }, route.query)" data-property-utilities-add>{{ t('propertyUtilities.add') }}</RouterLink>
    </Button>
  </EmptyState>
  <UtilitySheets :property-id="props.storeId" />
</template>
