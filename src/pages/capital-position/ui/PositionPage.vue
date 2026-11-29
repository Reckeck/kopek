<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute } from 'vue-router'

import { positionTitle, useCryptoPositions } from '@/entities/crypto-position'
import { useScreenTitle } from '@/shared/lib/page-title'
import { Button } from '@/shared/ui/button'
import { EmptyState } from '@/shared/ui/empty-state'
import { PageColumn } from '@/shared/ui/page-container'
import { SectionState } from '@/shared/ui/section-state'
import { Skeleton } from '@/shared/ui/skeleton'

import PositionBreakdown from './PositionBreakdown.vue'
import PositionHero from './PositionHero.vue'
import PositionLinks from './PositionLinks.vue'
import PositionLoan from './PositionLoan.vue'
import PositionParts from './PositionParts.vue'

/**
 * A DeFi position (pool: phone 383915, desktop 1018485; lending and staking: 384058, 1018650), from «DeFi-позиции» and
 * the DeFi card of «Капитал»: the net result with what went in and what it is worth, how the result came about, and
 * the lower card of its kind — what a loan holds and owes, or what a pool or a stake is made of. Read-only: the
 * position is read from the network. One reading column on a desktop too (Q26).
 */
const route = useRoute()
const { t } = useI18n()
const positions = useCryptoPositions()

const position = computed(() => (positions.data.value ?? []).find((entry) => entry.id === route.params.id) ?? null)
/** «ETH / USDC» for a pool (its pair says it all), «Aave v3 · USDC» for the rest. */
const title = computed(() => {
  const found = position.value
  if (!found) return null
  return found.kind === 'pool' ? found.name : positionTitle(found)
})
useScreenTitle(title)
</script>

<template>
  <!-- One reading column (owner, 27.11; Q26): hero → breakdown → loan or parts → links. -->
  <PageColumn>
    <template v-if="position">
      <PositionHero :position="position" data-capital-position />
      <PositionBreakdown :position="position" />
      <PositionLoan v-if="position.kind === 'lending'" :position="position" />
      <PositionParts v-else :position="position" />
      <PositionLinks :position="position" />
    </template>
    <template v-else-if="positions.isPending.value">
      <Skeleton class="h-48 rounded-3xl" data-capital-position-loading />
      <Skeleton class="h-80 rounded-xl" />
    </template>
    <SectionState v-else-if="positions.error.value" :error="positions.error.value" @retry="positions.refetch()" />
    <EmptyState v-else :title="t('positionScreen.missing')" :description="t('positionScreen.missingHint')" data-capital-position-missing>
      <Button as-child variant="outline"><RouterLink :to="{ name: 'crypto-positions' }">{{ t('positionScreen.toList') }}</RouterLink></Button>
    </EmptyState>
  </PageColumn>
</template>
