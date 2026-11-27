<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ChevronRight, Wallet } from 'lucide-vue-next'

import { CHAIN_LABELS } from '@/shared/lib/chains'
import { pageEntityKey } from '@/shared/lib/entity-link'
import { formatQuantity } from '@/shared/lib/format'
import { storeIcon } from '@/shared/lib/store-icons'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { Card } from '@/shared/ui/card'
import { ListRow } from '@/shared/ui/list-row'

import type { AssetView } from '../model/use-asset-view'
import AssetCardHead from './AssetCardHead.vue'

/**
 * «Где лежит» (boards 383072, 1017793): every account holding the asset, biggest first — its name, the coin as it holds
 * it and the network under it, the amount at the end; a row opens the account.
 */
const props = defineProps<{ view: AssetView }>()
const { t } = useI18n()

const stores = computed(() => new Map(flattenStoreTree(props.view.tree.data.value ?? []).map((node) => [node.store.id, node.store])))
const rows = computed(() =>
  (props.view.holdings.data.value?.rows ?? [])
    .filter((row) => Number(row.quantity) !== 0)
    .map((row) => {
      const store = stores.value.get(row.store_id)
      const chain = row.asset.chain && row.asset.chain !== 'fiat' ? CHAIN_LABELS[row.asset.chain] : null
      const where = chain ?? (row.path.length ? row.path.join(' › ') : null)
      return {
        row,
        icon: store ? storeIcon(store) : Wallet,
        subtitle: where ? `${row.asset.symbol} · ${where}` : row.asset.symbol,
        to: { name: 'wallet', params: { id: row.store_id } },
      }
    }),
)
</script>

<template>
  <Card v-if="rows.length" flush class="overflow-hidden" data-tour="asset-places" data-asset-places>
    <AssetCardHead :title="t('assetScreen.places')" />
    <div class="divide-y divide-border">
      <RouterLink
        v-for="entry in rows"
        :key="`${entry.row.store_id}:${entry.row.asset.chain}`"
        :to="entry.to"
        :data-entity="pageEntityKey(entry.to)"
        class="flex items-center gap-3 px-4 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset
          pointer-fine:hover:bg-muted/50"
        data-asset-place
      >
        <ListRow class="min-w-0 flex-1" size="large" :title="entry.row.store_name" :subtitle="entry.subtitle" :icon="entry.icon">
          <template #value>{{ formatQuantity(entry.row.quantity, 4) }}</template>
        </ListRow>
        <ChevronRight class="size-4.5 shrink-0 text-tertiary" />
      </RouterLink>
    </div>
  </Card>
</template>
