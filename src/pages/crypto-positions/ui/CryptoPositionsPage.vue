<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Layers } from 'lucide-vue-next'

import { positionTotals, useCryptoPositions } from '@/entities/crypto-position'
import { CryptoRisksBlock } from '@/widgets/crypto-risks'
import { PositionResultRow } from '@/widgets/position-result'
import { useCryptoModule } from '@/shared/lib/crypto-module'
import { Card } from '@/shared/ui/card'
import { PageColumn } from '@/shared/ui/page-container'
import { SectionState } from '@/shared/ui/section-state'

import { ALL_POSITIONS, filterPositions, type PositionFilter } from '../lib/positions-overview'
import PositionsAddresses from './PositionsAddresses.vue'
import PositionsFilters from './PositionsFilters.vue'
import PositionsHero from './PositionsHero.vue'
import PositionsYield from './PositionsYield.vue'

/**
 * «DeFi-позиции» (boards 441684 phone, 1020853 desktop; closed ones as on 384191). One reading column (owner,
 * 27.11; Q26): the result card with the split by protocol, the chips (kind, network, «Показать закрытые»),
 * «Вложено → сейчас» row by row with the note on «≈», «Доходность», then the followed addresses. Read-only: a position is read from the
 * network, never typed in.
 */
const { t } = useI18n()
const positions = useCryptoPositions()
const cryptoModule = useCryptoModule()
const filter = ref<PositionFilter>({ ...ALL_POSITIONS })

const all = computed(() => positions.data.value ?? [])
const shown = computed(() => filterPositions(all.value, filter.value))
const open = computed(() => shown.value.filter((position) => position.status === 'open'))
const closed = computed(() => shown.value.filter((position) => position.status === 'closed'))
const hasClosed = computed(() => all.value.some((position) => position.status === 'closed'))
const missing = computed(() => positionTotals(all.value).missing)
</script>

<template>
  <!-- One reading column (owner, 27.11; Q26): hero → filters → open → closed → yield → addresses. -->
  <PageColumn data-crypto-positions-page>
    <CryptoRisksBlock v-if="cryptoModule.on.value" />
    <SectionState
      :loading="positions.isPending.value"
      :error="positions.error.value"
      :empty="all.length === 0"
      :empty-title="t('cryptoTrack.positions.empty.title')"
      :empty-description="t('cryptoTrack.positions.empty.description')"
      :empty-icon="Layers"
      skeleton="list"
      @retry="positions.refetch()"
    >
      <div class="grid min-w-0 gap-4 lg:gap-6">
        <PositionsHero :positions="open" />
        <PositionsFilters v-model="filter" :positions="all" :has-closed="hasClosed" />
        <Card flush class="overflow-hidden" data-tour="defi-list">
          <h3 class="flex min-h-14 items-center px-4 pt-2 text-base font-medium">
            {{ filter.closed ? t('cryptoTrack.result.open') : t('cryptoTrack.result.flow') }}
          </h3>
          <div v-if="open.length" class="divide-y divide-border">
            <PositionResultRow v-for="position in open" :key="position.id" :position="position" class="px-4" />
          </div>
          <p v-else class="px-4 pb-4 text-sm text-muted-foreground" data-positions-none>{{ t('cryptoTrack.overview.none') }}</p>
        </Card>
        <Card v-if="filter.closed && closed.length" flush class="overflow-hidden" data-positions-closed>
          <h3 class="flex min-h-14 items-center px-4 pt-2 text-base font-medium">{{ t('cryptoTrack.result.closed') }}</h3>
          <div class="divide-y divide-border">
            <PositionResultRow v-for="position in closed" :key="position.id" :position="position" class="px-4" data-position-closed />
          </div>
        </Card>
        <p class="-mt-2 text-xs text-muted-foreground" data-tour="defi-fees">
          {{ t('cryptoTrack.result.note') }}
          <template v-if="missing"> {{ t('cryptoTrack.positions.summary.missing', { count: missing }) }}.</template>
        </p>
        <PositionsYield :positions="shown" />
      </div>
    </SectionState>
    <PositionsAddresses />
  </PageColumn>
</template>
