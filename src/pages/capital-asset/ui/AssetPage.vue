<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute } from 'vue-router'
import { ListFilter } from 'lucide-vue-next'

import { assetSearchText } from '@/shared/lib/asset-ref'
import { hereBackQuery } from '@/shared/lib/drill'
import { useScreenTitle } from '@/shared/lib/page-title'
import { emptyTxFilter, txFilterToQuery } from '@/shared/lib/tx-filter'
import { Button } from '@/shared/ui/button'
import { SectionState } from '@/shared/ui/section-state'
import { Skeleton } from '@/shared/ui/skeleton'

import { useAssetView } from '../model/use-asset-view'
import AssetAlerts from './AssetAlerts.vue'
import AssetHero from './AssetHero.vue'
import AssetPlaces from './AssetPlaces.vue'
import AssetPrice from './AssetPrice.vue'

/**
 * An asset (phone 383072, desktop 1017793), from the coin rows of «Капитал» and «Крипто» and every `asset:` link: one
 * coin gathered from every account — what it is worth and how that moved, where it lies, its price with source and
 * time, its alerts, and its operations. The desktop puts the card on the left and the rest on the right.
 */
const route = useRoute()
const { t } = useI18n()
const key = computed(() => String(route.params.id ?? ''))
const view = useAssetView(key)
useScreenTitle(() => view.asset.value.symbol)

const operations = computed(() => ({
  name: 'transactions',
  query: { ...txFilterToQuery(emptyTxFilter({ text: assetSearchText(key.value) })), ...hereBackQuery() },
}))
</script>

<template>
  <div v-if="view.holdings.data.value" class="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 lg:gap-6" data-capital-asset>
    <AssetHero :view="view" />
    <div class="grid min-w-0 gap-4 lg:gap-6">
      <AssetPlaces :view="view" />
      <AssetPrice :view="view" />
      <AssetAlerts :view="view" />
      <Button as-child variant="chip" class="h-9 justify-self-start px-3 text-sm">
        <RouterLink :to="operations" data-asset-operations>
          <ListFilter />{{ t('assetScreen.operations', { symbol: view.asset.value.symbol }) }}
        </RouterLink>
      </Button>
    </div>
  </div>
  <SectionState v-else-if="view.holdings.error.value" :error="view.holdings.error.value" @retry="view.holdings.refetch()" />
  <div v-else class="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 lg:gap-6" data-capital-asset-loading>
    <Skeleton class="h-96 rounded-3xl" />
    <Skeleton class="h-64 rounded-xl" />
  </div>
</template>
