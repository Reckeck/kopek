<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Coins } from 'lucide-vue-next'

import { useCryptoPositions } from '@/entities/crypto-position'
import { Money } from '@/entities/currency'
import { useStoreTree } from '@/shared/api/queries'
import { PageColumn } from '@/shared/ui/page-container'
import { SectionState } from '@/shared/ui/section-state'
import { useNetWorth } from '@/widgets/net-worth'

import { cryptoAssets } from '../../lib/capital-shares'
import { groupAccounts } from '../../lib/group-accounts'
import { useCryptoChanges } from '../../model/use-crypto-changes'
import CardHead from '../capital/CardHead.vue'
import CryptoAssetsCard from '../capital/CryptoAssetsCard.vue'
import CryptoMoreCard from './CryptoMoreCard.vue'

/**
 * «Крипто» (boards 441535 phone, 1020684 desktop): all the crypto, its worth in dollars and its move over the month;
 * the coins; «Ещё» with the DeFi positions, the trades and the connected addresses. Two columns on a desktop.
 */
const { t } = useI18n()
const tree = useStoreTree()
const positions = useCryptoPositions()
const worth = useNetWorth('all')
const changes = useCryptoChanges()

const group = computed(() => groupAccounts(tree.data.value ?? []).find((entry) => entry.key === 'crypto') ?? null)
const coins = computed(() => cryptoAssets(group.value?.nodes ?? []))
const usd = computed(() => (group.value?.nodes ?? []).reduce((sum, node) => sum + Number(node.subtree_usd), 0))
const exchanges = computed(() =>
  (group.value?.nodes ?? []).filter((node) => node.store.kind === 'exchange').map((node) => ({ id: node.store.id, name: node.store.name })),
)
const currency = computed(() => worth.currency.value || undefined)
const showUsd = computed(() => !!currency.value && currency.value.toUpperCase() !== 'USD')
/** The crypto part of the capital against the month before (the capital report). */
const month = computed(() => {
  const points = worth.points.value
  const last = points.at(-1)
  const before = points.at(-2)
  return last && before ? Number(last.crypto) - Number(before.crypto) : null
})
</script>

<template>
  <!-- One reading column (owner, 27.11; Q26): total → assets → more. -->
  <PageColumn>
    <SectionState
      :loading="tree.isPending.value"
      :error="tree.error.value"
      :empty="!group"
      :empty-title="t('capitalScreen.crypto.empty')"
      :empty-icon="Coins"
      skeleton="report"
      @retry="tree.refetch()"
    >
      <div class="grid min-w-0 gap-4 lg:gap-6" data-capital-crypto data-tour="capital-crypto">
        <div class="grid gap-0.5" data-crypto-total>
          <p class="text-sm text-muted-foreground">{{ t('capitalScreen.crypto.all') }}</p>
          <p class="figure"><Money :amount="group?.total ?? 0" :currency="currency" :decimals="0" /></p>
          <p class="truncate text-sm font-medium tabular-nums" :class="(month ?? 0) < 0 ? 'text-destructive' : 'text-success'">
            <template v-if="showUsd">≈ <Money :amount="usd" currency="USD" :decimals="0" /></template>
            <template v-if="showUsd && month !== null"> · </template>
            <template v-if="month !== null">
              <Money :amount="month" :currency="currency" :decimals="0" signed /> {{ t('capitalScreen.perMonth') }}
            </template>
          </p>
        </div>
        <CryptoAssetsCard v-if="coins.length" :items="coins" :changes="changes" :currency="currency">
          <template #head><CardHead :title="t('capitalScreen.crypto.assets')" /></template>
        </CryptoAssetsCard>
        <CryptoMoreCard :positions="positions.data.value ?? []" :exchanges="exchanges" />
      </div>
    </SectionState>
  </PageColumn>
</template>
