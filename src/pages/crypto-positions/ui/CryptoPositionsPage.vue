<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMediaQuery } from '@vueuse/core'
import { Layers } from 'lucide-vue-next'

import { positionTotals, useCryptoPositions } from '@/entities/crypto-position'
import { PositionResultRow } from '@/widgets/position-result'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'

import { ALL_POSITIONS, filterPositions, type PositionFilter } from '../lib/positions-overview'
import PositionsAddresses from './PositionsAddresses.vue'
import PositionsFilters from './PositionsFilters.vue'
import PositionsHero from './PositionsHero.vue'
import PositionsYield from './PositionsYield.vue'

/**
 * «DeFi-позиции» (boards 441684 phone, 1020853 desktop; closed ones as on 384191). The board leaves the left column
 * nearly empty; the owner asked for an overview there (27.11): the result card with the split by protocol, the chips
 * (kind, network, «Показать закрытые») and «Доходность». The right column keeps «Вложено → сейчас» row by row and the
 * note on «≈». A phone reads the result, the chips, the list, then the rest. Read-only: a position is read from the
 * network, never typed in.
 */
const { t } = useI18n()
const positions = useCryptoPositions()
const filter = ref<PositionFilter>({ ...ALL_POSITIONS })
const wide = useMediaQuery('(min-width: 1024px)')

const all = computed(() => positions.data.value ?? [])
const shown = computed(() => filterPositions(all.value, filter.value))
const open = computed(() => shown.value.filter((position) => position.status === 'open'))
const closed = computed(() => shown.value.filter((position) => position.status === 'closed'))
const hasClosed = computed(() => all.value.some((position) => position.status === 'closed'))
const missing = computed(() => positionTotals(all.value).missing)
</script>

<template>
  <div class="grid gap-6">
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
      <div class="grid items-start gap-4 lg:grid-cols-2 lg:gap-6">
        <div class="grid min-w-0 gap-4">
          <PositionsHero :positions="open" />
          <PositionsFilters v-model="filter" :positions="all" :has-closed="hasClosed" />
          <PositionsYield v-if="wide" :positions="shown" />
        </div>
        <div class="grid min-w-0 gap-4">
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
          <p class="text-xs text-muted-foreground" data-tour="defi-fees">
            {{ t('cryptoTrack.result.note') }}
            <template v-if="missing"> {{ t('cryptoTrack.positions.summary.missing', { count: missing }) }}.</template>
          </p>
          <PositionsYield v-if="!wide" :positions="shown" />
        </div>
      </div>
    </SectionState>
    <PositionsAddresses />
  </div>
</template>
