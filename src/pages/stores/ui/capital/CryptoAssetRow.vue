<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ChevronRight, Coins } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { pageEntityKey } from '@/shared/lib/entity-link'
import { formatPct, formatQuantity } from '@/shared/lib/format'
import { EntityMenu } from '@/shared/ui/entity-menu'
import { ListRow } from '@/shared/ui/list-row'

import { type CryptoAsset, isStablecoin } from '../../lib/capital-shares'

/**
 * A coin of «Крипто › Активы» (boards 441535, 1020684, the crypto card of 441799): ticker, «0,0221 · Ledger», its
 * worth and the price move under it; a stablecoin says so instead. The row opens the coin (Asset, 383072).
 */
const props = defineProps<{ item: CryptoAsset; change: number | null; currency?: string }>()
const { t } = useI18n()

const subtitle = computed(() => `${formatQuantity(props.item.quantity, 4)} · ${props.item.place}`)
const stable = computed(() => isStablecoin(props.item.asset))
const target = computed(() => ({ name: 'capital-asset', params: { id: props.item.key } }))
</script>

<template>
  <!-- A right click (a long press on touch): the coin's actions — its page, its operations, a price alert. -->
  <EntityMenu :target="{ kind: 'asset', id: props.item.key }" :title="props.item.asset.symbol" :description="subtitle">
  <RouterLink
    :to="target"
    :data-entity="pageEntityKey(target)"
    data-entity-open="page"
    class="flex items-center gap-3 px-4 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset
      pointer-fine:hover:bg-muted/50"
    :data-crypto-asset="props.item.key"
  >
    <ListRow class="min-w-0 flex-1" size="large" :title="props.item.asset.symbol" :subtitle="subtitle" :icon="Coins">
      <template #value>
        <span class="grid justify-items-end">
          <Money :amount="props.item.value" :currency="props.currency" :decimals="0" />
          <span v-if="stable" class="text-xs font-normal text-muted-foreground">{{ t('capitalScreen.crypto.stable') }}</span>
          <span v-else-if="props.change !== null" class="text-xs font-normal text-muted-foreground">
            {{ formatPct(props.change, { signed: true, decimals: 1 }) }} {{ t('capitalScreen.crypto.perDay') }}
          </span>
        </span>
      </template>
    </ListRow>
    <ChevronRight class="size-4.5 shrink-0 text-tertiary" />
  </RouterLink>
  </EntityMenu>
</template>
