<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ChevronRight, Link2 } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { ListRow } from '@/shared/ui/list-row'

/**
 * The crypto group as one row of the accounts card (boards 441287, 441799): «Крипто — Bybit, Ledger, 3
 * DeFi-позиции», the sum and the same in dollars under it; it opens «Крипто» (board 441535).
 */
const props = defineProps<{ nodes: StoreTreeNode[]; total: number; positions: number; currency?: string }>()
const { t } = useI18n()

const subtitle = computed(() => {
  const names = props.nodes.map((node) => node.store.name)
  if (props.positions) names.push(t('capitalScreen.cryptoRow.positions', props.positions))
  return names.join(', ')
})
const usd = computed(() => props.nodes.reduce((sum, node) => sum + Number(node.subtree_usd), 0))
const showUsd = computed(() => !!props.currency && props.currency.toUpperCase() !== 'USD')
</script>

<template>
  <RouterLink
    :to="{ name: 'capital-crypto' }"
    class="flex items-center gap-3 px-4 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset
      pointer-fine:hover:bg-muted/50"
    data-capital-crypto-row
  >
    <ListRow class="min-w-0 flex-1" size="large" :title="t('accountsScreen.group.crypto')" :subtitle="subtitle" :icon="Link2">
      <template #value>
        <span class="grid justify-items-end">
          <Money :amount="props.total" :currency="props.currency" :decimals="0" />
          <span v-if="showUsd" class="text-xs font-normal text-muted-foreground">≈ <Money :amount="usd" currency="USD" :decimals="0" /></span>
        </span>
      </template>
    </ListRow>
    <ChevronRight class="size-4.5 shrink-0 text-tertiary" />
  </RouterLink>
</template>
